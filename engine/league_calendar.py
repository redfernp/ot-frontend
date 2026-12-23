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


def summarise(rows, now):
    """Season figures from FootyStats league-matches rows. now: aware datetime."""
    stamp = now.timestamp()
    done = [m for m in rows if m.get("status") == "complete"
            and m.get("homeGoalCount", -1) >= 0 and m.get("awayGoalCount", -1) >= 0]
    upcoming = sorted((m for m in rows if m.get("status") == "incomplete"
                       and (m.get("date_unix") or 0) > stamp), key=lambda m: m["date_unix"])
    dates = [m["date_unix"] for m in rows if m.get("date_unix")]
    teams = {m.get("homeID") for m in rows} | {m.get("awayID") for m in rows}
    teams.discard(None)
    n = len(done)
    goals = [m["homeGoalCount"] + m["awayGoalCount"] for m in done]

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
        "btts_pct": _pct(sum(1 for m in done if m["homeGoalCount"] > 0 and m["awayGoalCount"] > 0), n),
        "over15_pct": _pct(sum(1 for g in goals if g >= 2), n),
        "over25_pct": _pct(sum(1 for g in goals if g >= 3), n),
        "home_win_pct": _pct(sum(1 for m in done if m["homeGoalCount"] > m["awayGoalCount"]), n),
        "draw_pct": _pct(sum(1 for m in done if m["homeGoalCount"] == m["awayGoalCount"]), n),
        "away_win_pct": _pct(sum(1 for m in done if m["homeGoalCount"] < m["awayGoalCount"]), n),
    }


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
    for lg in leagues:
        try:
            entries[lg["name"]] = summarise(pipeline.season_matches(lg["current_season_id"]), now)
        except SystemExit:
            print("skipped %s: feed error" % lg["name"])
    save(entries, now)
    print("wrote %d leagues to %s" % (len(entries), PATH))
    return 0


if __name__ == "__main__":
    sys.exit(main())
