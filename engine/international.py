"""National-team previews from quoted markets and pooled results only."""
import datetime as dt
from pathlib import Path
import urllib.error

from build_registry import tier_for
import closing
import footystats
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
WINDOW = 730 * 86400
MIN_GAMES = 5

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
        if not books:
            if not all(prices):
                continue
            probs, _ = market_anchor.consensus(
                {k: {"feed": v} for k, v in zip(names, prices)}, names)
        for selection, field, price, prob in zip(selections, fields, prices, probs):
            p = float(prob)
            label = labels[selection]
            rows.append(dict(group=group, selection=label, prob=p, price=round(1 / p, 2)))
            if price and p == max(probs):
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


def stats(match, history):
    pack = dict(home=match["home_name"], away=match["away_name"], sections=[],
                timing=dict(home=None, away=None),
                note="Results across the last two years of international football, including friendlies. "
                     "We show form and goals once a team has played five games.")
    rows = {}
    brief = []
    for side in ("home", "away"):
        games = history.get(match[side + "ID"], [])
        count = len(games)
        pack[side + "_matches"] = count
        values = {"Games played": count}
        if count >= MIN_GAMES:
            wins = sum(a > b for _, a, b in games)
            draws = sum(a == b for _, a, b in games)
            losses = count - wins - draws
            gf, ga = sum(a for _, a, _ in games), sum(b for _, _, b in games)
            values.update({"Last five (latest first)": "".join(
                "W" if a > b else "D" if a == b else "L" for _, a, b in games[:5]),
                "Wins": wins, "Draws": draws, "Losses": losses,
                "Goals scored": gf, "Goals conceded": ga,
                "Scored per game": f"{gf/count:.2f}", "Conceded per game": f"{ga/count:.2f}"})
            brief.append(dict(text=f"{pack[side]} scored {gf} and conceded {ga} in {count} games.",
                              bar=dict(type="record", side=side, wins=wins, draws=draws, losses=losses)))
        for label, value in values.items():
            row = rows.setdefault(label, dict(label=label, home=None, away=None,
                                              home_raw=None, away_raw=None))
            row[side] = str(value)
    pack["sections"].append(dict(title="International form", rows=list(rows.values())))
    return pack, brief


def preview(match, competition, history, observed_at):
    rows, pick = markets(match)
    if not rows:
        return None, None
    pack, brief = stats(match, history)
    tier = tier_for("International " + competition, match["home_name"], match["away_name"])
    tip = None
    if pick:
        field = pick.pop("field")
        tip = store.make_tip(match, tier=tier, competition=competition, published_at=observed_at, **pick)
        tip["role"] = "main"
        closing.publish(tip, match.get("odds_comparison"), field, observed_at)
    kickoff = dt.datetime.fromtimestamp(match["date_unix"], dt.UTC)
    fixture = dict(international=True, tier=tier, match_id=match["id"], competition=competition,
                   season_id=match.get("competition_id"),
                   home=pack["home"], away=pack["away"], kickoff=kickoff.isoformat(),
                   kickoff_unix=match["date_unix"], stat_pack=pack, stats_brief=brief,
                   probabilities=rows, tips=[closing.page_tip(tip, tip["model_prob"])] if tip else [],
                   profile=[], top_scores=[], rationale=None)
    return fixture, tip


def scan(season_matches, now, only_season=None):
    """Read the selected national competitions, including overlapping editions."""
    cutoff = now.timestamp()
    start_year = dt.datetime.fromtimestamp(cutoff - WINDOW, dt.UTC).year
    chosen = footystats.get("league-list", chosen_leagues_only="true")["data"]
    matches, upcoming = [], {}
    for league in chosen:
        name = league["name"].removeprefix("International ")
        if league["country"] != "International" or name not in TOURNAMENTS | {FRIENDLIES}:
            continue
        for season in league["season"]:
            if int(season["year"]) % 10000 < start_year:
                continue
            rows = season_matches(season["id"])
            matches.extend(rows)
            if name == FRIENDLIES or (only_season and str(season["id"]) != str(only_season)):
                continue
            for m in rows:
                if m["status"] == "incomplete" and m["date_unix"] > cutoff:
                    upcoming[m["id"]] = (name, season["id"], m)

    history = pool(matches, cutoff)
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
        fixture, tip = preview(merged, name, history, now.isoformat(timespec="seconds"))
        if fixture:
            yield fixture, tip


def save(directory, fixtures, tips, now, only_season=None):
    """Keep tournament previews separate from domestic day files."""
    path = Path(directory) / "international.json"
    existing = store.load_day(path)["fixtures"] if path.exists() else []
    ids = {fx["match_id"] for fx in fixtures}

    def retain(fx):
        if fx["match_id"] in ids:
            return False
        if only_season and str(fx.get("season_id")) != str(only_season):
            return True
        return now.timestamp() - 30 * 86400 <= fx["kickoff_unix"] <= now.timestamp()

    keep = [fx for fx in existing if retain(fx)]
    for day in {tip["kickoff"][:10] for tip in tips}:
        store.add_tips(day, [tip for tip in tips if tip["kickoff"][:10] == day])
    if existing or fixtures:
        store.save_day(str(path), {"fixtures": keep + fixtures})
