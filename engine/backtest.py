"""Walk-forward backtest, and the numbers we publish from it.

Every figure on the record page comes out of this file, so the record is
reproducible rather than asserted. Run it again and you get the same table.

The rules that keep it honest:

  * The model is refitted before each matchday on matches played strictly
    before that day. It never sees a result it is being asked to predict. Fit
    once on the whole season and the record looks far better than it is, which
    is how most published backtests are produced.
  * Selection uses the live pipeline's own rule, imported from it, not a rule
    tuned afterwards to make the table look better.
  * Prices are the bookmaker's pre-match prices from the feed, so the P&L is
    what a reader would actually have got.
  * Calibration is measured over every market we price, not only the ones we
    tipped, because selection would otherwise flatter it.
  * The confidence correction is refitted walk-forward too, on matches played
    strictly before the day it is applied to. Fitting it once on the whole
    season and then reporting how well calibrated that season looks would be
    marking our own homework with the answers in front of us.

    One consequence is worth knowing when reading the calibration table: the
    correction cannot switch on until enough matches have been played, so the
    early part of the season is measured uncorrected and the published figure
    is a blend. It understates what the correction is worth rather than
    overstating it, which is the direction to err in.

  python backtest.py --season 17146
"""
import argparse
import collections
import datetime
import json
import os
import sys

import calibrate
import extra_markets
import footystats
import fit_anchor
import markets
import model
import pipeline
import store

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "data", "backtest.json")

BURN_IN = 80          # matches needed before the first bet is allowed
STAKE = 10.0          # level stakes, in pounds, for a table people can read
BANDS = [(0, 20), (20, 30), (30, 40), (40, 50), (50, 60),
         (60, 70), (70, 80), (80, 90), (90, 101)]


def _month(unix):
    return datetime.datetime.fromtimestamp(unix, datetime.UTC).strftime("%Y-%m")


def walk_forward(season_id, played):
    rows = footystats.get("league-matches", season_id=season_id)["data"]
    done = sorted([m for m in rows if m.get("status") == "complete"
                   and m.get("homeGoalCount") is not None],
                  key=lambda m: m["date_unix"])
    if len(done) <= BURN_IN:
        raise SystemExit("season %s has only %d completed matches" % (season_id, len(done)))

    days = sorted({datetime.datetime.fromtimestamp(m["date_unix"], datetime.UTC).date()
                   for m in done})

    for day in days:
        cutoff = datetime.datetime.combine(
            day, datetime.time.min, datetime.UTC).timestamp()
        history = [m for m in done if m["date_unix"] < cutoff]
        if len(history) < BURN_IN:
            continue
        try:
            dc = model.DixonColes().fit(done, cutoff)
        except ValueError:
            continue

        # Fitted only on matches already played, so this day is unseen.
        params = calibrate.fit(played)
        day_played = []

        for fx in done:
            if datetime.datetime.fromtimestamp(fx["date_unix"], datetime.UTC).date() != day:
                continue
            raw_grid = dc.grid(fx["homeID"], fx["awayID"])
            if raw_grid is None:
                continue
            day_played.append((raw_grid, fx["homeGoalCount"], fx["awayGoalCount"]))
            grid = calibrate.apply_grid(raw_grid, params)
            yield day, fx, raw_grid, grid
        # Only now, with the day played, may its results inform the fit.
        played.extend(day_played)


def anchor_backtest(seasons, cutoff):
    tiers = {lg["previous_season_id"]: lg["tier"] for lg in pipeline.load_leagues()}
    samples = []
    counts = {}
    for sid in seasons:
        if sid in counts or sid not in tiers:
            raise ValueError("Expected distinct previous season IDs in leagues.json")
        counts[sid] = 0
        for _, fx, _, grid in walk_forward(sid, []):
            odds = footystats.match(fx["id"]).get("odds_comparison")
            row = fit_anchor.sample(fx, grid, odds, tiers[sid])
            if row:
                samples.append(row)
                counts[sid] += 1
    return dict(seasons=counts, **fit_anchor.evaluate(samples, cutoff))


def run(season_id, verbose=True):
    bets = []
    preds, preds_raw = [], []   # corrected and uncorrected, to show the effect
    played = []                 # (grid, home goals, away goals) already settled
    for day, fx, raw_grid, grid in walk_forward(season_id, played):
        raw = model.markets_from_grid(raw_grid)
        probs = model.markets_from_grid(grid)
        quoted = extra_markets.quoted(fx, fx.get("odds_comparison"))
        raw.update(quoted)
        probs.update(quoted)

        # Calibration over everything we price, before any selection.
        for key, field in pipeline.ODDS_FIELD.items():
            p = probs.get(key)
            if p is None:
                continue
            try:
                res = markets.settle_one(key[0], fx, key[1], key[2])
            except Exception:
                continue
            if res in (markets.VOID, markets.PUSH):
                continue
            won = 1 if res == markets.WON else 0
            preds.append((float(p), won))
            preds_raw.append((float(raw[key]), won))

        cands = pipeline.candidates(probs, fx)
        _, main = pipeline.pick_two(cands)
        if main is None:
            continue
        try:
            res = markets.settle_one(main["market"], fx, main["selection"], main["line"])
        except Exception:
            continue
        if res in (markets.VOID, markets.PUSH):
            continue
        pl = markets.profit(res, main["odds"], STAKE)
        bets.append({
            "month": _month(fx["date_unix"]),
            "market": main["market"],
            "selection": main["selection"],
            "line": main["line"],
            "price": main["odds"],
            "model_prob": round(main["p"], 4),
            "result": res,
            "profit": round(pl, 2),
        })
        if verbose:
            print("  %s: %d bets so far" % (day, len(bets)), end="\r")

    # The correction the live site will use is fitted on everything settled
    # here. For a fixture played tomorrow that is still out of sample.
    live = calibrate.fit(played)
    if live is not None:
        live["season_id"] = season_id
        live["fitted_at"] = datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")
        calibrate.save(live)
    return summarise(season_id, bets, preds, preds_raw, live)


def _bucket(bets):
    won = sum(1 for b in bets if b["result"] == markets.WON)
    staked = STAKE * len(bets)
    profit = sum(b["profit"] for b in bets)
    prices = [b["price"] for b in bets]
    return {
        "bets": len(bets),
        "won": won,
        "lost": len(bets) - won,
        "strike_rate": round(100.0 * won / len(bets), 1) if bets else None,
        "average_odds": round(sum(prices) / len(prices), 2) if prices else None,
        "staked": round(staked, 2),
        "profit": round(profit, 2),
        "roi": round(100.0 * profit / staked, 1) if staked else None,
    }


def summarise(season_id, bets, preds, preds_raw=None, live=None):
    by_month = collections.OrderedDict()
    for month in sorted({b["month"] for b in bets}):
        by_month[month] = _bucket([b for b in bets if b["month"] == month])

    by_market = {}
    for key in sorted({_market_key(b) for b in bets}):
        by_market[key] = _bucket([b for b in bets if _market_key(b) == key])

    calibration = calibrate.reliability(preds, BANDS)
    rms = calibrate.rms(calibration)
    before = calibrate.reliability(preds_raw or [], BANDS)

    doc = {
        "generated_at": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
        "season_id": season_id,
        "stake": STAKE,
        "overall": _bucket(bets),
        "by_month": by_month,
        "by_market": by_market,
        "calibration": {
            "rows": calibration,
            "predictions": len(preds),
            "mean_predicted": round(100.0 * sum(p for p, _ in preds) / len(preds), 1) if preds else None,
            "mean_actual": round(100.0 * sum(w for _, w in preds) / len(preds), 1) if preds else None,
            "rms_error": rms,
            "corrected": live is not None,
            # Kept so the record page can show what the correction was worth,
            # rather than only claiming that one is applied.
            "uncorrected_rows": before,
            "uncorrected_rms_error": calibrate.rms(before) if before else None,
        },
    }
    return doc


def _market_key(bet):
    return bet["market"] if bet["line"] is None else "%s %s" % (bet["market"], bet["line"])


def main(argv=None):
    ap = argparse.ArgumentParser(description="Walk-forward backtest.")
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--season")
    mode.add_argument("--anchor", type=int, nargs="+", help="Previous season IDs for the anchor fit")
    ap.add_argument("--cutoff", default="2026-03-01", help="First UTC day of anchor holdout")
    ap.add_argument("--out")
    args = ap.parse_args(argv)
    if args.anchor:
        doc = anchor_backtest(args.anchor, args.cutoff)
        print(json.dumps(doc, indent=2))
        if args.out:
            store.save_day(args.out, doc)
        return 0
    args.out = args.out or OUT
    doc = run(args.season)
    store.save_day(args.out, doc)
    o = doc["overall"]
    print("\n%d bets, %s%% strike, avg odds %s, P/L %+.2f, ROI %s%%"
          % (o["bets"], o["strike_rate"], o["average_odds"], o["profit"], o["roi"]))
    c = doc["calibration"]
    print("calibration: %d predictions, mean %s%% predicted vs %s%% actual, RMS %s pts"
          % (c["predictions"], c["mean_predicted"], c["mean_actual"], c["rms_error"]))
    if c.get("uncorrected_rms_error") is not None:
        print("  before correction: RMS %s pts" % c["uncorrected_rms_error"])
        # Matched on band name, not zipped: correcting the probabilities moves
        # some of them between bands, so the two tables can differ in length.
        after = {r["band"]: r for r in c["rows"]}
        for a in c["uncorrected_rows"]:
            b = after.get(a["band"])
            if b is None:
                print("  %-8s n=%-5d gap %+.1f -> band now empty" % (a["band"], a["n"], a["gap"]))
                continue
            print("  %-8s said %5.1f got %5.1f (gap %+.1f, n=%d)  ->  said %5.1f got %5.1f (gap %+.1f, n=%d)"
                  % (a["band"], a["predicted"], a["actual"], a["gap"], a["n"],
                     b["predicted"], b["actual"], b["gap"], b["n"]))
    print("wrote %s" % args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
