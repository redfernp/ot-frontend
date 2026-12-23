"""Daily results for every match FootyStats covers, one file per UK date.

The market pages (BTTS, Over 2.5, Over 1.5, Correct Score, Acca) show tips the
paul365 plugin publishes. Those tips carry no FootyStats match id, so they are
not in the engine's own ledger and settle.py cannot settle them. Instead this
job writes the final scores for each recent day, and the site build matches
each tip to its result by date and team names (src/lib/tipResults.ts).
Scores are after 90 minutes, which is what the tips cover. When extra time was
played and the goal times are missing, the score is left empty and the site
shows no result for that tip.

One API call per day (two on very busy days), so the default eight days costs
about ten calls an hour. Files only change when a score or status changes.

  python results.py              today and the previous 7 days
  python results.py --days 14    further back
"""
import argparse
import datetime
import json
import os
import zoneinfo

import extra_time
import footystats

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "data", "results")
LONDON = zoneinfo.ZoneInfo("Europe/London")


def day_matches(day):
    rows, page = [], 1
    while True:
        resp = footystats.get("todays-matches", date=day, timezone="Europe/London", page=page)
        rows += resp.get("data") or []
        pager = resp.get("pager") or {}
        if pager.get("current_page", 1) >= pager.get("max_page", 1):
            return rows
        page += 1


def compact(m):
    hg, ag = extra_time.score_at_90(m) or (None, None)
    return {
        "id": m.get("id"),
        "home": m.get("home_name"),
        "away": m.get("away_name"),
        "ko": m.get("date_unix"),
        "status": m.get("status"),
        "hg": hg,
        "ag": ag,
    }


def write(day, matches):
    path = os.path.join(OUT, day + ".json")
    body = json.dumps({"date": day, "matches": matches}, ensure_ascii=False, indent=0) + "\n"
    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            if fh.read() == body:
                return False
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(body)
    os.replace(tmp, path)
    return True


def run(days=8):
    os.makedirs(OUT, exist_ok=True)
    today = datetime.datetime.now(LONDON).date()
    for back in range(days):
        day = (today - datetime.timedelta(days=back)).isoformat()
        matches = sorted((compact(m) for m in day_matches(day)), key=lambda m: m["id"] or 0)
        done = sum(1 for m in matches if m["status"] == "complete")
        changed = write(day, matches)
        print("%s  %3d matches, %3d complete%s" % (day, len(matches), done, "  (updated)" if changed else ""))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=8)
    run(ap.parse_args().days)
