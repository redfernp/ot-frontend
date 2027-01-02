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


# National-team and continental competitions sit outside the club model
# ("deferred" in leagues.json), but their pages quote season figures too.
# Club cups among them are counted from the group stage, like UEFA's.
GROUP_STAGE_ONLY = {"Africa CAF Champions League", "Africa CAF Confederations Cup", "Asia AFC Champions League",
                    "South America Copa Libertadores", "South America Copa Sudamericana"}
# The feed lists each older World Cup as its own competition.
OLD_EDITIONS = {"International FIFA World Cup 2018 Russia", "International FIFA World Cup 2022 Qatar"}
EARLIER = {"International World Cup": {"id": 7432, "year": 2022}}
DAY = 86400


def group_stage(rows):
    """Rows from the first round that runs to at least five matchdays. Qualifying
    rounds are numbered 0, 1 or 2 in the feed, so matchday 1 alone proves nothing.
    Empty until the group stage is in the feed."""
    weeks = {}
    for m in rows:
        weeks.setdefault(m.get("roundID"), set()).add(m.get("game_week") or 0)
    groups = {rid for rid, seen in weeks.items() if max(seen) >= 5}
    starts = [m["date_unix"] for m in rows if m.get("roundID") in groups and m.get("date_unix")]
    return [m for m in rows if (m.get("date_unix") or 0) >= min(starts)] if starts else []


def mark_extra_time(rows):
    """Older tournament rows can lack the extra_time flag (Euro 2024, World Cup 2022):
    a goal timed after minute 90 ("105", not "90+5") shows it was played."""
    def late(m):
        minutes = [str(t).split("+")[0].strip(" '") for t in (m.get("homeGoals") or []) + (m.get("awayGoals") or [])]
        return any(t.isdigit() and int(t) > 90 for t in minutes)
    return [dict(m, extra_time=1) if late(m) else m for m in rows]


def edition(name, rows, now):
    """summarise() for one edition of a deferred competition."""
    stamp = now.timestamp()
    rows = mark_extra_time([m for m in rows if m.get("status") != "canceled"])
    # Many suspended fixtures mean the whole event was postponed (2027 Asian Cup,
    # moved by eleven months). The feed keeps the old dates, so name no next game.
    postponed = sum(m.get("status") == "suspended" for m in rows) * 4 >= len(rows) > 0
    out = summarise(group_stage(rows) if name in GROUP_STAGE_ONLY else rows, now)
    whole = summarise(rows, now)
    for key in ("season_start", "season_end", "next_kickoff", "next_match"):
        out[key] = None if postponed and key.startswith("next") else whole[key]
    if out["next_match"]:  # the feed still uses the country's old name
        out["next_match"] = out["next_match"].replace("FYR Macedonia", "North Macedonia")
    last = max((m.get("date_unix") or 0 for m in rows), default=0)
    # Two quiet weeks: knockout rounds reach the feed only after the draw.
    out["finished"] = bool(out["matches_played"]) and last < stamp - 14 * DAY
    return out


def internationals(leagues, chosen, stored, fetch, now):
    """Entries for the deferred competitions, newest edition first. The edition
    comes from the feed's own list, so a new one is picked up without a registry
    rebuild. Figures for a long finished edition are reused, not fetched again."""
    import international  # local import: only this path needs it
    seasons = {c["name"]: sorted(c["season"], key=lambda s: int(str(s["year"])[-4:]), reverse=True) for c in chosen}
    out = {}
    for lg in leagues:
        name = lg["name"]
        if name in OLD_EDITIONS:
            continue
        options = list(seasons.get(name) or [])
        if name in EARLIER and len(options) < 2:
            options.append(EARLIER[name])
        kept = (stored or {}).get(name) or {}
        try:
            while options:
                season = options.pop(0)
                end = kept.get("season_end") if kept.get("season_id") == season["id"] else None
                if end and kept.get("finished") and datetime.datetime.fromisoformat(end) < now - datetime.timedelta(days=120):
                    out[name] = kept
                    break
                rows = fetch(season["id"])
                if not rows:
                    continue
                entry = edition(name, rows, now)
                entry.update(season_id=season["id"], season=season_label(season["year"]), last_season=None)
                if options:
                    old = kept.get("last_season") or {}
                    if old.get("id") != options[0]["id"]:
                        full = edition(name, fetch(options[0]["id"]), now)
                        old = {"id": options[0]["id"], "season": season_label(options[0]["year"]),
                               **{k: full[k] for k in FIGURES}} if full["matches_played"] else None
                    entry["last_season"] = old
                out[name] = entry
                break
        except (SystemExit, KeyError):
            continue
    for name, entry in out.items():
        # The page must not promise a tip in a competition the engine never tips.
        entry["tipped"] = name.removeprefix("International ") in international.TOURNAMENTS
    return out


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
    import footystats
    import pipeline  # local import: pipeline imports this module too

    ap = argparse.ArgumentParser(description="Refresh league-calendar.json")
    ap.add_argument("--league", action="append", help="registry name; repeat. Default: all")
    args = ap.parse_args(argv)
    now = datetime.datetime.now(datetime.UTC)
    leagues = pipeline.load_leagues()
    deferred = pipeline.load_deferred()
    if args.league:
        leagues = [lg for lg in leagues if lg["name"] in args.league]
        deferred = [lg for lg in deferred if lg["name"] in args.league]
    entries = {}
    stored = load()["leagues"]
    for lg in leagues:
        try:
            entries[lg["name"]] = summarise(
                pipeline.season_matches(lg["current_season_id"]), now, skips_qualifying(lg["name"]))
            entries[lg["name"]]["last_season"] = last_season(lg, stored, pipeline.season_matches, now)
        except SystemExit:
            print("skipped %s: feed error" % lg["name"])
    if deferred:
        chosen = footystats.get("league-list", chosen_leagues_only="true")["data"]
        entries.update(internationals(deferred, chosen, stored, pipeline.season_matches, now))
    save(entries, now)
    print("wrote %d leagues to %s" % (len(entries), PATH))
    return 0


if __name__ == "__main__":
    sys.exit(main())
