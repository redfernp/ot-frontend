"""Daily tip pipeline.

For every chosen league with fixtures in the window: fit the score model on that
season's completed matches, price each fixture off one grid, pick two bets, build
the match profile, write the tips into the ledger and a page payload for Astro.

  python pipeline.py --hours 48            fixtures in the next 48 hours
  python pipeline.py --league 17146        one season only
  python pipeline.py --dry-run             print, write nothing

Design notes, all of them consequences of the 2025/26 backtest:

  * Two picks a match. A confidence pick at any price (reads well, roughly 3
    winners in 4) and a main bet at 1.50 or better (a price worth placing).
  * No edge claim anywhere. The model does not beat the market and the pages
    must never say otherwise. `model_prob` is stored for calibration tracking,
    not to be printed as an edge.
  * Data sufficiency gate. Under MIN_MATCHES completed in a season the fit is
    not trustworthy, so the league is skipped rather than published thin.
"""
import argparse
import datetime
import functools
import json
import os
import sys

from main_bets import CORE_MARKETS, MAX_ODDS, eligible
import calibrate
import closing
import extra_markets
import footystats
import head_to_head
import insight
import international
import league_calendar
import model
import market_anchor
import betbuilder
import match_profile
import statpack
import players
import store

HERE = os.path.dirname(os.path.abspath(__file__))
LEAGUES = os.path.join(HERE, "data", "leagues.json")
FIXTURES_DIR = os.path.join(HERE, "data", "fixtures")
BANKER_DIR = os.path.join(HERE, "data", "banker")
BUILDER_DIR = os.path.join(HERE, "data", "betbuilder")

MIN_MATCHES = 40        # completed matches needed before a league is priced
# Banker Bet of the Day. The search intent for "banker" is literally shortest
# favourites, so the list is the day's highest model probabilities across every
# fixture, not one per match. A floor stops it filling up with 1.15 shots.
BANKER_COUNT = 3
BANKER_MIN_ODDS = 1.25

# Bet builders. One per match on the page, the strongest for that fixture.
BUILDERS_PER_MATCH = 1

ODDS_FIELD = {
    **extra_markets.FIELDS,
    ("1x2", "home", None): "odds_ft_1", ("1x2", "draw", None): "odds_ft_x",
    ("1x2", "away", None): "odds_ft_2",
    ("btts", "yes", None): "odds_btts_yes", ("btts", "no", None): "odds_btts_no",
    ("goals", "over", 1.5): "odds_ft_over15", ("goals", "under", 1.5): "odds_ft_under15",
    ("goals", "over", 2.5): "odds_ft_over25", ("goals", "under", 2.5): "odds_ft_under25",
    ("goals", "over", 3.5): "odds_ft_over35", ("goals", "under", 3.5): "odds_ft_under35",
}

PRETTY = {
    ("1x2", "home"): "%(home)s to win", ("1x2", "draw"): "Draw",
    ("1x2", "away"): "%(away)s to win",
    ("btts", "yes"): "Both teams to score", ("btts", "no"): "Both teams to score: no",
}


def label(market, selection, line, home, away):
    key = (market, selection)
    if key in PRETTY:
        return PRETTY[key] % {"home": home, "away": away}
    if market == "goals":
        return "%s %s goals" % (selection.capitalize(), line)
    return extra_markets.label(market, selection, line, home, away)


def load_leagues():
    with open(LEAGUES, encoding="utf-8") as fh:
        return [lg for lg in json.load(fh)["leagues"] if not lg.get("deferred")]


def load_deferred():
    """National-team and continental competitions: page figures only, no club model."""
    with open(LEAGUES, encoding="utf-8") as fh:
        return [lg for lg in json.load(fh)["leagues"] if lg.get("deferred")]


def season_matches(sid):
    response = footystats.get("league-matches", season_id=sid)
    rows = list(response["data"])
    for page in range(2, int((response.get("pager") or {}).get("max_page", 1)) + 1):
        rows.extend(footystats.get("league-matches", season_id=sid, page=page)["data"])
    return rows


def priced(fixture):
    return all(closing.decimal(fixture.get(k)) for k in ("odds_ft_1", "odds_ft_x", "odds_ft_2"))


def anchor_quotes(fx, odds):
    """Use complete feed lines when the book-by-book comparison is missing.
    Never pass the fallback to closing-line capture as a named bookmaker.
    """
    quotes = dict(odds) if isinstance(odds, dict) else {}
    for market, fields in (
        ("FT Result", {"Home": "odds_ft_1", "Draw": "odds_ft_x", "Away": "odds_ft_2"}),
        ("Goals Over/Under", {"Under 2.5": "odds_ft_under25", "Over 2.5": "odds_ft_over25"}),
    ):
        if market_anchor.consensus(quotes.get(market), tuple(fields))[1]:
            continue
        if all(closing.decimal(fx.get(k)) for k in fields.values()):
            quotes[market] = {label: {"feed": fx[key]} for label, key in fields.items()}
    return quotes


def candidates(probs, fixture):
    out = []
    for key, field in ODDS_FIELD.items():
        odds = closing.decimal(fixture.get(field))
        if key not in probs or not odds or odds > MAX_ODDS:
            continue
        out.append({"market": key[0], "selection": key[1], "line": key[2],
                    "p": probs[key], "odds": float(odds)})
    return out


def favoured_side(cands):
    """Drop any selection our own model does not prefer in its own market.

    Without this the main bet is simply the highest probability that clears the
    minimum price, and on a one-sided match every short selection is filtered
    out by price until the draw is what is left. The pipeline really did offer
    "Draw at 17%" as the headline bet on a fixture it scored 2.45 against 0.66.
    Tipping a side we think is the less likely one is indefensible at any price,
    so the rule is simple: within a market we publish the outcome the model
    favours, or nothing from that market at all.
    """
    best = {}
    for c in cands:
        key = (c["market"], c["line"])
        if key not in best or c["p"] > best[key]["p"]:
            best[key] = c
    return list(best.values())


def pick_two(cands):
    """Confidence pick at any price, main bet at a placeable price."""
    cands = favoured_side(c for c in cands if c["market"] in CORE_MARKETS)
    if not cands:
        return None, None
    conf = max(cands, key=lambda c: c["p"])
    placeable = [c for c in cands if eligible(c["market"], c["odds"])]
    main = max(placeable, key=lambda c: c["p"]) if placeable else None
    # Confidence is not published separately. Exclude the main from bankers below.
    return conf, main


def best_per_market(cands):
    """Strongest selection in each market for one fixture."""
    best = {}
    for c in cands:
        cur = best.get(c["market"])
        if cur is None or c["p"] > cur["p"]:
            best[c["market"]] = c
    return list(best.values())


def hub_picks(fixture):
    """Keep the strongest row per hub market alongside the daily fixture.
    These are already priced rows, separate from the settled tips record.
    """
    if not fixture.get("stat_pack"):
        return []
    groups = {"Double chance", "Team goals", "Win to nil", "Corners", "Anytime goalscorer"}
    rows = fixture["probabilities"] + (fixture.get("player_props") or {}).get("rows", [])
    return best_per_market(
        {"market": row["group"], "selection": row["selection"], "p": row["prob"]}
        for row in rows if row["group"] in groups and 0 < row["prob"] < 1
    )


def pick_bankers(published, count=BANKER_COUNT):
    """The day's strongest selections across every fixture.

    One per match would put the same bet on every page, because under 3.5 goals
    genuinely is the most likely outcome in most matches. Picking across the
    whole day gives a short, varied list that is worth reading.
    """
    cands = [t for fx in published for t in fx.get("banker_candidates") or []
             if t["market"] in CORE_MARKETS]
    cands.sort(key=lambda t: t["model_prob"], reverse=True)
    chosen, seen_matches, seen_markets = [], set(), set()
    # At most one per market. Without this the list is three copies of "under
    # 3.5 goals", because that really is the most likely outcome in most
    # matches: correct, repetitive, and not what a reader means by a banker.
    for tip in cands:
        if tip["match_id"] in seen_matches or tip["market"] in seen_markets:
            continue
        chosen.append(tip)
        seen_matches.add(tip["match_id"])
        seen_markets.add(tip["market"])
        if len(chosen) >= count:
            break
    return chosen


def corner_expectation(home, away, league):
    def f(t, k):
        v = (t.get("stats") or t).get(k)
        return float(v) if isinstance(v, (int, float)) else None
    a = f(home, "cornersTotalAVG_home")
    b = f(away, "cornersTotalAVG_away")
    if a is None or b is None:
        return None
    return (a + b) / 2.0


def run(hours=48, only_season=None, dry_run=False, verbose=True):
    now = datetime.datetime.now(datetime.UTC)
    until = now + datetime.timedelta(hours=hours)
    leagues = load_leagues()
    # Fitted by the backtest on settled results. None early on, which means no
    # correction rather than a guessed one.
    cal = calibrate.load()
    weights = market_anchor.load()
    if verbose:
        print(calibrate.describe(cal))
    if only_season:
        leagues = [l for l in leagues if str(l["current_season_id"]) == str(only_season)]

    published = []
    ledger = {}
    skipped = []
    calendar = {}
    stored_calendar = league_calendar.load()["leagues"]

    for lg in leagues:
        sid = lg["current_season_id"]
        try:
            rows = season_matches(sid)
        except SystemExit:
            skipped.append((lg["name"], "feed error"))
            continue
        # Next fixture date and season figures for the league page text,
        # taken from rows already fetched (no extra calls).
        calendar[lg["name"]] = league_calendar.summarise(
            rows, now, league_calendar.skips_qualifying(lg["name"]))
        calendar[lg["name"]]["last_season"] = league_calendar.last_season(
            lg, stored_calendar, season_matches, now)

        upcoming = [m for m in rows
                    if m.get("status") == "incomplete" and priced(m)
                    and now.timestamp() <= m["date_unix"] <= until.timestamp()]
        if not upcoming:
            continue

        done = [m for m in rows if m.get("status") == "complete"]
        if len(done) < MIN_MATCHES:
            skipped.append((lg["name"], "only %d completed matches" % len(done)))
            continue

        try:
            dc = model.DixonColes().fit(done, now.timestamp())
        except ValueError as exc:
            skipped.append((lg["name"], str(exc)))
            continue

        teams = {t["id"]: t for t in footystats.get("league-teams", season_id=sid, include="stats")["data"]}
        season = footystats.get("league-season", season_id=sid)["data"]

        squads = players.squads(sid)
        for fx in upcoming:
            raw_grid = dc.grid(fx["homeID"], fx["awayID"])
            if raw_grid is None:
                continue
            # League rows usually omit comparison prices. Fetch once before
            # deriving any selections, including same-match combinations.
            odds = fx.get("odds_comparison")
            # Every priced match gets its own page (Paul, 21 December 2026), so
            # the plugin's old tip post for it can 301 there instead of
            # staying live as a thin page.
            has_page = True
            if not odds or (has_page and fx.get("h2h") is None):
                detail = footystats.match(fx["id"])
                if not odds:
                    odds = detail.get("odds_comparison")
                    fx = {**fx, **{k: detail[k] for k in ODDS_FIELD.values() if k in detail}}
                if detail.get("h2h") is not None:
                    fx = {**fx, "h2h": detail["h2h"]}
            if not priced(fx):
                continue
            observed_at = datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")
            original = calibrate.apply_grid(raw_grid, cal)
            unanchored = model.markets_from_grid(original)
            grid, anchor_info = market_anchor.apply(original, anchor_quotes(fx, odds), lg["tier"], weights)
            probs = model.markets_from_grid(grid)
            probs.update(extra_markets.quoted(fx, odds))
            # Expected goals are read back off the corrected grid rather than
            # taken from the fit, or the projected score printed at the top of
            # the page would belong to a different distribution than the rest.
            lam = model.expected_goals(grid)
            cands_all = candidates(probs, fx)
            _, main = pick_two(cands_all)

            # Built once and shared: the builder quotes rows out of this, so
            # the two must be the same object, not two calls that could drift.
            prob_table = insight.probability_table(
                grid, fx.get("home_name"), fx.get("away_name"), probs)

            # Keep the feed quote separate from the model price used on the match page.
            for row in prob_table:
                if row["group"] == "Match result":
                    field = {"Draw": "odds_ft_x", fx["home_name"] + " to win": "odds_ft_1",
                             fx["away_name"] + " to win": "odds_ft_2"}.get(row["selection"])
                elif row["group"] == "Both teams to score":
                    field = "odds_btts_" + row["selection"].lower()
                elif row["group"] == "Total goals":
                    side, line, _ = row["selection"].split()
                    field = "odds_ft_" + side.lower() + line.replace(".", "")
                else:
                    continue
                if quote := closing.decimal(fx.get(field)):
                    row["book_price"] = quote

            home_t, away_t = teams.get(fx["homeID"], {}), teams.get(fx["awayID"], {})
            corners = corner_expectation(home_t, away_t, season)

            # Stat packs are built for the fixtures people search for, and
            # European ties are read off the clubs' domestic form rather than
            # a handful of continental games.
            pack = None
            if has_page:
                h_src, h_from = statpack.resolve(fx["homeID"], home_t, lg["name"])
                a_src, a_from = statpack.resolve(fx["awayID"], away_t, lg["name"])
                pack = statpack.build(h_src, a_src, fx.get("home_name"),
                                      fx.get("away_name"), h_from, a_from)
            else:
                h_src, a_src = home_t, away_t

            def _tip(c, role):
                t = store.make_tip(
                    fx, c["market"], c["selection"], c["odds"], line=c["line"],
                    model_prob=round(c["p"], 4), tier=lg["tier"], competition=lg["name"],
                    evidence=label(c["market"], c["selection"], c["line"],
                                   fx.get("home_name"), fx.get("away_name")))
                t["role"] = role
                # The listing line. One countable fact, or nothing: a reason
                # that is not tied to a number is what makes tipster copy
                # worthless, so we would rather print the selection alone.
                t["stat_line"] = statpack.headline(
                    c["market"], c["selection"], c["line"], h_src, a_src,
                    fx.get("home_name"), fx.get("away_name"))
                key = c["market"], c["selection"], c["line"]
                if not t["stat_line"]:
                    t["stat_line"] = extra_markets.venue_stat(key, fx, done)
                closing.publish(t, odds, ODDS_FIELD[key], observed_at)
                t["line_history"]["model_before_anchor"] = unanchored.get(key)
                ledger[t["id"]] = t
                return dict(closing.page_tip(t, c["p"]), book_price=c["odds"])

            # The main bet goes on the match page, so it is always published.
            # The confidence pick is only a candidate: it enters the ledger
            # further down if it makes the banker list. Writing every candidate
            # would put bets in the public record that nobody ever published.
            tips = [_tip(main, "main")] if main else []

            builders = betbuilder.build(grid, fx.get("home_name"), fx.get("away_name"),
                                        top=BUILDERS_PER_MATCH)
            for b in builders:
                bt = store.make_tip(
                    fx, "bet_builder", "builder", b["fair_price"],
                    model_prob=b["joint_prob"], tier=lg["tier"], competition=lg["name"],
                    evidence=" + ".join(l["label"] for l in b["legs"]))
                bt["selection"] = [{"market": l["market"], "selection": l["selection"],
                                    "line": l["line"]} for l in b["legs"]]
                bt["price_source"] = "model_fair"
                bt["role"] = "builder"
                bt["naive_prob"] = b["naive_prob"]
                # Leg labels with what each one adds to the price, so the page
                # can show that no leg is dead weight.
                bt["leg_detail"] = [
                    {"label": l["label"], "prob": l["p"], "adds": add}
                    for l, add in zip(b["legs"], b["leg_price_added"])
                ]
                bt["correlation_effect"] = b["correlation_effect"]
                bt["stat_line"] = statpack.builder_headline(
                    bt["selection"], h_src, a_src,
                    fx.get("home_name"), fx.get("away_name"))
                closing.publish(bt, odds, None, observed_at)
                ledger[bt["id"]] = bt
                tips.append(closing.page_tip(bt))

            published.append({
                "match_id": fx["id"], "competition": lg["name"], "tier": lg["tier"],
                "home": fx.get("home_name"), "away": fx.get("away_name"),
                "kickoff": datetime.datetime.fromtimestamp(fx["date_unix"], datetime.UTC)
                                   .isoformat(timespec="seconds"),
                "kickoff_unix": fx["date_unix"],
                "anchor": anchor_info,
                "category_ids": lg.get("category_ids", []),
                "country": lg["country"],
                "expected_goals": {"home": round(lam[0], 2), "away": round(lam[1], 2)},
                # Six rather than three: "correct score prediction" is a real
                # query and three rows is not an answer to it.
                "top_scores": [{"score": s, "p": round(p, 4), "price": round(1 / p, 2)}
                               for s, p in model.correct_scores(grid, 6)],
                "profile": match_profile.build(home_t, away_t, season,
                                             lam[0], lam[1], corners),
                "stat_pack": pack,
                "h2h": head_to_head.record(fx, club=True) if pack else None,
                # Only on fixtures that get their own page, because that is
                # the only place the builder is rendered and the grid is the
                # largest thing in this payload.
                "builder": (betbuilder.web_payload(
                    grid, fx.get("home_name"), fx.get("away_name"), probs)
                    if pack else None),
                # Every market we price, not just the one we tipped. A reader
                # weighing a bet we did not pick still gets our number for it,
                # and it costs nothing: the grid already holds it.
                "probabilities": prob_table,
                "pricing": insight.PRICING,
                "player_props": players.build(grid, squads, done, fx),
                "rationale": (insight.rationale(
                    {"label": label(main["market"], main["selection"], main["line"],
                                    fx.get("home_name"), fx.get("away_name")),
                     "prob": main["p"], "market": main["market"], "stat_line": tips[0]["stat_line"]},
                    grid, lam[0], lam[1], h_src, a_src,
                    fx.get("home_name"), fx.get("away_name")) if main else None),
                "tips": tips,
                "builders": builders,
                "banker_candidates": [
                    _tip(c, "banker") for c in best_per_market(cands_all)
                    if c["market"] in CORE_MARKETS and c["odds"] >= BANKER_MIN_ODDS and c is not main],
            })

    # Bankers are a daily list, so choose them within each kickoff date rather
    # than across the whole window, which could span two days.
    n_bankers = 0
    for day in {fx["kickoff"][:10] for fx in published}:
        same_day = [fx for fx in published if fx["kickoff"][:10] == day]
        chosen = {t["id"] for t in pick_bankers(same_day)}
        for fx in same_day:
            for cand in fx.get("banker_candidates") or []:
                if cand["id"] in chosen:
                    fx["tips"].append(cand)
                    n_bankers += 1
    for fx in published:
        fx.pop("banker_candidates", None)
        fx["hub_picks"] = hub_picks(fx)
        first = next((t for t in fx["tips"] if t["role"] == "main"), None)
        fx["card_stat"] = statpack.card_stat(fx["stat_pack"], first)
        fx["stats_brief"] = statpack.stats_brief(fx["stat_pack"], fx["match_id"], first)
        if first and not first.get("stat_line"):
            fx["intro_stat"] = fx.pop("card_stat")
        elif not first and fx["stat_pack"]:
            fx["intro_stat"] = statpack.intro_stat(fx["stat_pack"])

    # International results come from several seasons. Never send these
    # games through the club model, builder, banker or player paths.
    national, national_tips = [], []
    if not only_season or not leagues:
        fetch = functools.cache(season_matches)  # the page figures below reuse these rows
        for fixture, tip in international.scan(fetch, now, only_season, hours):
            national.append(fixture)
            if tip:
                national_tips.append(tip)
        if not dry_run:
            international.save(FIXTURES_DIR, national, national_tips, now, only_season)
            if calendar:
                chosen = footystats.get("league-list", chosen_leagues_only="true")["data"]
                calendar.update(league_calendar.internationals(load_deferred(), chosen, stored_calendar, fetch, now))
    if verbose:
        print("national team previews: %d" % len(national))
        print("fixtures priced: %d, bankers: %d" % (len(published), n_bankers))
        for name, why in skipped:
            print("  skipped %s: %s" % (name, why))

    if dry_run:
        return published + national

    if calendar:  # no leagues ran (e.g. a test run): leave the file alone
        league_calendar.save(calendar, now)
    byday = {}
    for fx in published:
        day = fx["kickoff"][:10]
        byday.setdefault(day, []).append(fx)
    for day, fixtures in byday.items():
        store.add_tips(day, [ledger[t["id"]] for fx in fixtures for t in fx["tips"]])
        os.makedirs(FIXTURES_DIR, exist_ok=True)
        path = os.path.join(FIXTURES_DIR, "%s.json" % day)
        keep = store.retained_previews(path, fixtures, now, only_season)
        store.save_day(path, {"date": day, "fixtures": keep + fixtures})
        day_builders = [t for fx in fixtures for t in fx["tips"] if t.get("role") == "builder"]
        day_builders.sort(key=lambda t: t["model_prob"], reverse=True)
        os.makedirs(BUILDER_DIR, exist_ok=True)
        store.save_day(os.path.join(BUILDER_DIR, "%s.json" % day),
                       {"date": day, "builders": day_builders})
        day_bankers = [t for fx in fixtures for t in fx["tips"] if t.get("role") == "banker"]
        day_bankers.sort(key=lambda t: t["model_prob"], reverse=True)
        os.makedirs(BANKER_DIR, exist_ok=True)
        store.save_day(os.path.join(BANKER_DIR, "%s.json" % day),
                       {"date": day, "bankers": day_bankers})
    if verbose and byday:
        print("wrote %s" % ", ".join(sorted(byday)))
    return published + national


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build OddsTips tips from FootyStats.")
    ap.add_argument("--hours", type=int, default=48)
    ap.add_argument("--league", dest="season", default=None,
                    help="limit to one season id")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    run(hours=args.hours, only_season=args.season, dry_run=args.dry_run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
