"""National-team and continental club previews from quoted markets and pooled results only."""
import datetime as dt
from pathlib import Path
import urllib.error

from build_registry import tier_for
from main_bets import eligible
import closing
import footystats
import head_to_head
import market_anchor
import store

# Explicit selection keeps club competitions tagged "International" out.
TOURNAMENTS = {
    "UEFA Euro Championship", "UEFA Euro Qualifiers", "UEFA Nations League",
    "AFC Asian Cup", "Asian Cup Qualification", "Africa Cup of Nations",
    "Africa Cup of Nations Qualification", "African Nations Championship",
    "CONCACAF Gold Cup", "CONCACAF Nations League", "Copa America",
    "FIFA Arab Cup", "Gulf Cup of Nations", "World Cup",
    "FIFA World Cup 2018 Russia", "FIFA World Cup 2022 Qatar",
    "WC Qualification Africa", "WC Qualification Asia", "WC Qualification Europe",
    "WC Qualification South America", "WC Qualification CONCACAF",
    "WC Qualification Intercontinental Playoffs",
}
FRIENDLIES = "International Friendlies"
# Continental club cups mix leagues of very different strength, so they are
# priced from the market too, never from the club model.
CLUB_CUPS = {
    "South America Copa Libertadores", "South America Copa Sudamericana",
    "Asia AFC Champions League", "Africa CAF Champions League",
    "Africa CAF Confederations Cup", "CONCACAF Champions League",
    "FIFA Club World Cup", "FIFA Intercontinental Cup",
}
# Early prices here are thin and line-ups change late, so these wait for the
# club window instead of publishing as soon as a price appears.
LATE = CLUB_CUPS | {FRIENDLIES}
# Often only the match result is priced, and the favourite of three can be a
# 36% shot. A tip here has to be at least as likely to win as to lose.
LATE_MIN_CHANCE = 0.5
TIPPED = TOURNAMENTS | LATE
WINDOW = 730 * 86400
MIN_GAMES = 5
# A real book adds up to a little over 100%. Well outside this the feed is wrong
# (Azerbaijan 18.0, draw 7.5, San Marino 23.0), so the line is left out.
BOOK_TOTAL = (0.95, 1.25)

# Each line stands alone. An incomplete result book must not suppress a
# complete goals or BTTS line, or provide a missing outcome for another book.
LINES = (
    ("1x2", None, "Match result", ("home", "draw", "away"),
     ("odds_ft_1", "odds_ft_x", "odds_ft_2")),
    ("goals", 2.5, "Total goals", ("over", "under"),
     ("odds_ft_over25", "odds_ft_under25")),
    ("btts", None, "Both teams to score", ("yes", "no"),
     ("odds_btts_yes", "odds_btts_no")),
)


def markets(match):
    home, away = match["home_name"], match["away_name"]
    labels = {"home": home + " to win", "draw": "Draw", "away": away + " to win",
              "over": "Over 2.5 goals", "under": "Under 2.5 goals",
              "yes": "Both teams to score", "no": "At least one team to keep a clean sheet"}
    odds = match.get("odds_comparison")
    rows, picks = [], []
    for market, line, group, selections, fields in LINES:
        key, names, _ = closing.group(market, selections[0], line)
        quotes = odds.get(key) if isinstance(odds, dict) else None
        probs, books = market_anchor.consensus(quotes, names)
        prices = [closing.decimal(match.get(field)) for field in fields]
        if all(prices) and not BOOK_TOTAL[0] <= sum(1 / p for p in prices) <= BOOK_TOTAL[1]:
            continue
        if not books:
            if not all(prices):
                continue
            probs, _ = market_anchor.consensus(
                {k: {"feed": v} for k, v in zip(names, prices)}, names)
        for selection, field, price, prob in zip(selections, fields, prices, probs):
            p = float(prob)
            label = labels[selection]
            rows.append(dict(group=group, selection=label, prob=p, price=round(1 / p, 2)))
            if price:
                rows[-1]["book_price"] = price
            if price and eligible(market, price) and p == max(probs):
                picks.append(dict(market=market, line=line, selection=selection,
                                  evidence=label, price=price, model_prob=p, field=field))
    return rows, max(picks, key=lambda pick: pick["model_prob"], default=None)


def pool(matches, cutoff):
    """Deduplicate before counting. Exclude unfinished and future results."""
    by_team = {}
    seen = set()
    for m in matches:
        if (m["status"] != "complete" or m["id"] in seen or
                not cutoff - WINDOW <= m["date_unix"] < cutoff):
            continue
        a, b = m.get("homeGoalCount"), m.get("awayGoalCount")
        if not all(isinstance(n, int) and n >= 0 for n in (a, b)):
            continue
        seen.add(m["id"])
        for team, gf, ga in ((m["homeID"], a, b), (m["awayID"], b, a)):
            by_team.setdefault(team, []).append((m["date_unix"], gf, ga))
    for results in by_team.values():
        results.sort(reverse=True)
    return by_team


def stats(match, history, club_cup=False):
    source = ("Results from the last two years in the Copa Libertadores, Copa Sudamericana, the AFC, CAF and "
              "CONCACAF Champions Leagues, the CAF Confederation Cup and FIFA's club tournaments. Domestic league "
              "games are not included. " if club_cup else
              "Results across the last two years of international football, including friendlies. ")
    pack = dict(home=match["home_name"], away=match["away_name"], sections=[],
                timing=dict(home=None, away=None),
                note=source + "We show win and goal totals once a team has played five games.")
    rows = {}
    brief = []
    for side in ("home", "away"):
        games = history.get(match[side + "ID"], [])
        count = len(games)
        pack[side + "_matches"] = count
        values = {"Games played": count, "Last five (latest first)": "".join(
            "W" if a > b else "D" if a == b else "L" for _, a, b in games[:5])}
        if count >= MIN_GAMES:
            wins = sum(a > b for _, a, b in games)
            draws = sum(a == b for _, a, b in games)
            losses = count - wins - draws
            gf, ga = sum(a for _, a, _ in games), sum(b for _, _, b in games)
            values.update({"Wins": wins, "Draws": draws, "Losses": losses,
                "Goals scored": gf, "Goals conceded": ga,
                "Scored per game": f"{gf/count:.2f}", "Conceded per game": f"{ga/count:.2f}"})
            brief.append(dict(text=f"{pack[side]} scored {gf} and conceded {ga} in {count} {'continental ' if club_cup else ''}games.",
                              bar=dict(type="record", side=side, wins=wins, draws=draws, losses=losses)))
        for label, value in values.items():
            row = rows.setdefault(label, dict(label=label, home=None, away=None,
                                              home_raw=None, away_raw=None))
            row[side] = str(value)
    pack["sections"].append(dict(title="Continental form" if club_cup else "International form", rows=list(rows.values())))
    return pack, brief


def locked(now):
    """Main tips already published for these games. Goals and BTTS prices often
    follow the match result by a day, and must not replace a published pick."""
    return {tip["match_id"]: tip for _, _, tip in store.all_tips()
            if tip["competition"] in LATE and tip.get("role") == "main" and tip["kickoff_unix"] > now.timestamp()}


def preview(match, competition, history, observed_at, kept=None):
    rows, pick = markets(match)
    if not rows:
        return None, None
    if kept or (competition in LATE and pick and pick["model_prob"] < LATE_MIN_CHANCE):
        pick = None
    club_cup = competition in CLUB_CUPS
    pack, brief = stats(match, history, club_cup)
    tier = tier_for("International " + competition, match["home_name"], match["away_name"])
    tip = None
    if pick:
        field = pick.pop("field")
        tip = store.make_tip(match, tier=tier, competition=competition, published_at=observed_at, **pick)
        tip["role"] = "main"
        closing.publish(tip, match.get("odds_comparison"), field, observed_at)
    shown = [dict(closing.page_tip(tip, tip["model_prob"]), book_price=tip["price"])] if tip else []
    if kept:
        # Same selection, with today's chance so it agrees with the table.
        now = next((r for r in rows if r["selection"] == kept["evidence"]), None)
        chance = now["prob"] if now else kept["model_prob"]
        shown = [dict(closing.page_tip(kept, chance), model_prob=chance,
                      book_price=(now or {}).get("book_price", kept["price"]))]
    kickoff = dt.datetime.fromtimestamp(match["date_unix"], dt.UTC)
    fixture = dict(international=True, tier=tier, match_id=match["id"], competition=competition,
                   season_id=match.get("competition_id"),
                   home=pack["home"], away=pack["away"], kickoff=kickoff.isoformat(),
                   kickoff_unix=match["date_unix"], stat_pack=pack, stats_brief=brief,
                   h2h=head_to_head.record(match, club=club_cup),
                   probabilities=rows, tips=shown,
                   profile=[], top_scores=[], rationale=None)
    if club_cup:
        fixture["club_cup"] = True
    return fixture, tip


def scan(season_matches, now, only_season=None, hours=48):
    """Read the selected competitions, including overlapping editions."""
    cutoff = now.timestamp()
    start_year = dt.datetime.fromtimestamp(cutoff - WINDOW, dt.UTC).year
    chosen = footystats.get("league-list", chosen_leagues_only="true")["data"]
    national, clubs, upcoming = [], [], {}
    for league in chosen:
        name = league["name"].removeprefix("International ")
        if name not in TIPPED or (league["country"] != "International" and name not in CLUB_CUPS):
            continue
        for season in league["season"]:
            if int(season["year"]) % 10000 < start_year:
                continue
            rows = season_matches(season["id"])
            (clubs if name in CLUB_CUPS else national).extend(rows)
            if only_season and str(season["id"]) != str(only_season):
                continue
            for m in rows:
                if name in LATE and m["date_unix"] > cutoff + hours * 3600:
                    continue
                if m["status"] == "incomplete" and m["date_unix"] > cutoff:
                    upcoming[m["id"]] = (name, season["id"], m)

    histories = {False: pool(national, cutoff), True: pool(clubs, cutoff)}
    published = locked(now)
    for name, sid, match in upcoming.values():
        try:
            detail = footystats.match(match["id"])
        except (urllib.error.URLError, SystemExit):
            # A complete set of league-level prices can still stand alone.
            detail = {}
        if detail.get("status", "incomplete") != "incomplete":
            continue
        merged = {**match, **detail, "competition_id": sid}
        if merged["date_unix"] <= cutoff:
            continue
        fixture, tip = preview(merged, name, histories[name in CLUB_CUPS],
                               now.isoformat(timespec="seconds"), published.get(match["id"]))
        if fixture:
            yield fixture, tip


def save(directory, fixtures, tips, now, only_season=None):
    """Keep tournament previews separate from domestic day files."""
    path = Path(directory) / "international.json"
    keep = store.retained_previews(path, fixtures, now, only_season)
    for day in {tip["kickoff"][:10] for tip in tips}:
        store.add_tips(day, [tip for tip in tips if tip["kickoff"][:10] == day])
    if path.exists() or fixtures:
        store.save_day(str(path), {"fixtures": keep + fixtures})
