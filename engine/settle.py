"""Settlement job.

Finds pending tips whose match has finished, reads the result from FootyStats,
marks each tip won, lost, void or push, and rebuilds the public record.

Safe to run as often as you like. It only ever touches tips that are still
pending and whose kickoff is far enough in the past, and it writes day files
atomically. One API call per match, not per tip, so a day of ten fixtures with
four markets each costs ten calls.

  python settle.py              settle what is due
  python settle.py --dry-run    report without writing
  python settle.py --grace 180  minutes after kickoff before a match is read
"""
import argparse
import datetime
import sys

import closing
import extra_time
import footystats
import markets
import record
import store

# A football match plus half time and stoppage runs a shade under two hours.
# 150 minutes means we never ask for a result that is not there yet, which is
# what produces phantom voids.
DEFAULT_GRACE_MIN = 150


def due(tip, now, grace_min):
    if tip["status"] != store.PENDING:
        return False
    ko = datetime.datetime.fromtimestamp(tip["kickoff_unix"], datetime.UTC)
    return now >= ko + datetime.timedelta(minutes=grace_min)


def score_text(match):
    """The score the tips settled on, with the final score after it when extra
    time changed it."""
    full = "%s-%s" % (match.get("homeGoalCount"), match.get("awayGoalCount"))
    at_90 = extra_time.score_at_90(match)
    if at_90 is None:
        return full + " after extra time"
    score = "%s-%s" % at_90
    return score if score == full else "%s, %s after extra time" % (score, full)


def run(dry_run=False, grace_min=DEFAULT_GRACE_MIN, verbose=True):
    now = datetime.datetime.now(datetime.UTC)
    pending_by_match = {}
    docs = {}

    for path, doc, tip in store.all_tips():
        docs[path] = doc
        if due(tip, now, grace_min):
            pending_by_match.setdefault(tip["match_id"], []).append((path, tip))

    if not pending_by_match:
        if verbose:
            print("nothing due")
        return {"matches": 0, "settled": 0, "not_finished": 0, "unsettleable": 0}

    stats = {"matches": 0, "settled": 0, "not_finished": 0, "unsettleable": 0}
    touched = set()

    for match_id, tips in sorted(pending_by_match.items()):
        data = footystats.match(match_id)
        stats["matches"] += 1
        if str(data.get("status")) != "complete":
            # Postponed, abandoned or simply not updated yet. Leave it pending;
            # a later run will pick it up. Nothing is marked on a guess.
            stats["not_finished"] += len(tips)
            if verbose:
                print("  %s still %r, left pending (%d tips)"
                      % (match_id, data.get("status"), len(tips)))
            continue

        score = score_text(data)
        for path, tip in tips:
            try:
                outcome = markets.settle_one(
                    tip["market"], data, tip["selection"], tip.get("line"))
            except markets.Unsettleable as exc:
                tip["note"] = "unsettleable: %s" % exc
                stats["unsettleable"] += 1
                touched.add(path)
                if verbose:
                    print("  %s %s: %s" % (match_id, tip["market"], exc))
                continue
            closing.settle(tip, data)
            tip["status"] = "settled"
            tip["result"] = outcome
            tip["settled_at"] = now.isoformat(timespec="seconds")
            # A bet builder is priced from our own model, not from a bookmaker,
            # so there is no real price to compute profit against. Strike rate
            # is honest, a P/L against our own fair odds would not be.
            tip["profit"] = (None if tip.get("price_source") == "model_fair"
                             else markets.profit(outcome, tip["price"]))
            tip["note"] = "FT %s" % score
            stats["settled"] += 1
            touched.add(path)
            if verbose:
                pl = ("   n/a" if tip["profit"] is None
                      else "%+.2f" % tip["profit"])
                print("  %-9s %-14s %-10s %-6s %s  (FT %s)"
                      % (match_id, tip["market"], str(tip["selection"])[:10],
                         outcome, pl, score))

    if dry_run:
        if verbose:
            print("dry run, nothing written")
        return stats

    for path in sorted(touched):
        store.save_day(path, docs[path])
    rec = record.build()
    if verbose:
        o = rec["overall"]
        print("record: %s settled, %s won, strike %s%%, P/L %+.2f units, ROI %s%%"
              % (o["settled"], o["won"], o["strike_rate"], o["profit"], o["roi"]))
    return stats


def main(argv=None):
    ap = argparse.ArgumentParser(description="Settle OddsTips tips from FootyStats results.")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--grace", type=int, default=DEFAULT_GRACE_MIN,
                    help="minutes after kickoff before a match is read (default %d)"
                         % DEFAULT_GRACE_MIN)
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args(argv)
    run(dry_run=args.dry_run, grace_min=args.grace, verbose=not args.quiet)
    return 0


if __name__ == "__main__":
    sys.exit(main())
