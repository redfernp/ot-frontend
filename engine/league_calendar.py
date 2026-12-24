"""Per-league calendar and season figures for the league pages.

The league pages show SEO text that quotes real figures (goals per game, BTTS
rate) and, when no match is priced yet, the date of the next fixture. Both come
from the season's match list, which the pipeline already fetches, so this costs
no extra API calls.

Writes engine/data/league-calendar.json:
  {"updated": iso, "leagues": {"<registry name>": {...}}}

Run on its own to refresh some leagues without building tips:
  python engine/league_calendar.py --league "England Premier League" [--league ...]
"""
import argparse
import datetime
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, "data", "league-calendar.json")


def _pct(part, whole):
    return round(100.0 * part / whole, 1) if whole else None


def skips_qualifying(name):
    """UEFA club seasons start with weeks of summer qualifiers. Their pages quote
    figures from the league phase onwards."""
    return name.startswith("Europe UEFA ")


def main_stage(rows):
    """Drop everything before the first numbered matchday (the league phase)."""
    numbered = [m["date_unix"] for m in rows if (m.get("game_week") or 0) >= 1 and m.get("date_unix")]
    if not numbered:
        return rows
    start = min(numbered)
    return [m for m in rows if (m.get("date_unix") or 0) >= start]


def score_at_90(m):
    """(home, away) after 90 minutes. The feed's goal counts include extra time,
    but bets settle on 90 minutes, so cup figures drop goals scored after that.
    Falls back to the full score when the goal times are incomplete."""
    full = (m["homeGoalCount"], m["awayGoalCount"])
    if not m.get("extra_time"):
        return full
    times = (m.get("homeGoals") or [], m.get("awayGoals") or [])
    if (len(times[0]), len(times[1])) != full:
        return full
    try:
        return tuple(sum(1 for t in side if int(str(t).split("+")[0].strip(" '")) <= 90) for side in times)
    except ValueError:
        return full


def summarise(rows, now, skip_qualifying=False):
    """Season figures from FootyStats league-matches rows. now: aware datetime."""
    if skip_qualifying:
        rows = main_stage(rows)
    stamp = now.timestamp()
    done = [m for m in rows if m.get("status") == "complete"
            and m.get("homeGoalCount", -1) >= 0 and m.get("awayGoalCount", -1) >= 0]
    upcoming = sorted((m for m in rows if m.get("status") == "incomplete"
                       and (m.get("date_unix") or 0) > stamp), key=lambda m: m["date_unix"])
    dates = [m["date_unix"] for m in rows if m.get("date_unix")]
    teams = {m.get("homeID") for m in rows} | {m.get("awayID") for m in rows}
    teams.discard(None)
    n = len(done)
    scores = [score_at_90(m) for m in done]
    goals = [h + a for h, a in scores]

    def iso(ts):
        return datetime.datetime.fromtimestamp(ts, datetime.UTC).isoformat(timespec="minutes")

    nxt = upcoming[0] if upcoming else None
    return {
        "clubs": len(teams),
        "matches_total": len(rows),
        "matches_played": n,
        "season_start": iso(min(dates)) if dates else None,
        "season_end": iso(max(dates)) if dates else None,
        "next_kickoff": iso(nxt["date_unix"]) if nxt else None,
        "next_match": "%s v %s" % (nxt.get("home_name"), nxt.get("away_name")) if nxt else None,
        "goals_per_game": round(sum(goals) / n, 2) if n else None,
        "btts_pct": _pct(sum(1 for h, a in scores if h > 0 and a > 0), n),
        "over15_pct": _pct(sum(1 for g in goals if g >= 2), n),
        "over25_pct": _pct(sum(1 for g in goals if g >= 3), n),
        "home_win_pct": _pct(sum(1 for h, a in scores if h > a), n),
        "draw_pct": _pct(sum(1 for h, a in scores if h == a), n),
        "away_win_pct": _pct(sum(1 for h, a in scores if h < a), n),
    }


FIGURES = ("matches_played", "goals_per_game", "btts_pct", "over15_pct", "over25_pct",
           "home_win_pct", "draw_pct", "away_win_pct")


def season_label(year):
    """20262027 -> "2026/27", 2026 -> "2026"."""
    y = str(year or "")
    return "%s/%s" % (y[:4], y[6:]) if len(y) == 8 else y


def previous_label(year):
    y = str(year or "")
    if len(y) == 8:
        return season_label("%d%d" % (int(y[:4]) - 1, int(y[4:]) - 1))
    return str(int(y) - 1) if len(y) == 4 else ""


def last_season(league, stored, fetch, now):
    """Last season's figures, for the weeks when a new season has too few results
    to quote. They never change, so they are fetched once and then reused."""
    sid = league.get("previous_season_id")
    label = previous_label(league.get("current_season_year"))
    if not sid or not label:
        return None
    kept = ((stored or {}).get(league["name"]) or {}).get("last_season")
    if kept and kept.get("id") == sid:
        return kept
    try:
        full = summarise(fetch(sid), now, skips_qualifying(league["name"]))
    except (SystemExit, KeyError):
        return None
    if not full["matches_played"]:
        return None
    return {"id": sid, "season": label, **{k: full[k] for k in FIGURES}}


def load(path=None):
    path = path or PATH
    if not os.path.exists(path):
        return {"updated": None, "leagues": {}}
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def save(entries, now, path=None):
    """Merge entries (name -> summary) into the file; leagues not run keep theirs."""
    path = path or PATH
    data = load(path)
    data["leagues"].update(entries)
    data["leagues"] = dict(sorted(data["leagues"].items()))
    data["updated"] = now.isoformat(timespec="seconds")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=1, ensure_ascii=False)
        fh.write("\n")


def main(argv=None):
    import pipeline  # local import: pipeline imports this module too

    ap = argparse.ArgumentParser(description="Refresh league-calendar.json")
    ap.add_argument("--league", action="append", help="registry name; repeat. Default: all")
    args = ap.parse_args(argv)
    now = datetime.datetime.now(datetime.UTC)
    leagues = pipeline.load_leagues()
    if args.league:
        leagues = [lg for lg in leagues if lg["name"] in args.league]
    entries = {}
    stored = load()["leagues"]
    for lg in leagues:
        try:
            entries[lg["name"]] = summarise(
                pipeline.season_matches(lg["current_season_id"]), now, skips_qualifying(lg["name"]))
            entries[lg["name"]]["last_season"] = last_season(lg, stored, pipeline.season_matches, now)
        except SystemExit:
            print("skipped %s: feed error" % lg["name"])
    save(entries, now)
    print("wrote %d leagues to %s" % (len(entries), PATH))
    return 0


if __name__ == "__main__":
    sys.exit(main())
