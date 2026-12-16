"""Replay the December audit without writing to the ledger. Run python compression.py."""
import datetime
import json
from pathlib import Path

import numpy as np

import betbuilder
import market_anchor
import calibrate
import footystats
import model
from market_anchor import consensus, result


def summary(market, predictions):
    x, y = np.array(market), np.array(predictions)
    errors = 100 * (y - x)
    worst = np.abs(errors).max(axis=1)
    return dict(slope=np.polyfit(x.ravel(), y.ravel(), 1)[0].item(),
                median=float(np.median(worst)), maximum=float(worst.max()),
                over10=int(sum(worst > 10)), over20=int(sum(worst > 20)),
                favourite=float(errors[x >= .6].mean()), outsider=float(errors[x <= .2].mean()))


def anchored(grid, odds, fx, weights):
    g, info = market_anchor.apply(grid, odds, fx["tier"], weights)
    if fx["home"] in ("Manchester City", "Hull City"):
        win = {"k": "res", "v": "a" if fx["home"] == "Hull City" else "h"}
        over = {"k": "tot", "o": True, "n": 2.5}
        joint = betbuilder._region(g, win, over)
        product = betbuilder._region(g, win) * betbuilder._region(g, over)
        print(fx["home"], info, "expected goals", model.expected_goals(g),
              "scores", model.correct_scores(g, 3), "win and over 2.5",
              "joint", joint, 1/joint, "independent", product, 1/product)
    return g


def audit(match=footystats.match, league=None):
    if league is None:
        def league(sid):
            return footystats.get("league-matches", season_id=sid)["data"]

    folder = Path(__file__).parent / "data" / "fixtures"
    cal = calibrate.load()
    # Common pre-kickoff snapshot for the controlled refits.
    cutoff = datetime.datetime(2026, 12, 14, 12, tzinfo=datetime.UTC).timestamp()
    fits, market = {}, []
    variants = {k: [] for k in ("published", "calibrated", "raw", "no ridge")}
    weights = market_anchor.load()
    variants["anchored"] = []
    for day in (14, 15, 16):
        path = folder / f"2026-12-{day}.json"
        for fx in json.loads(path.read_text(encoding="utf8"))["fixtures"]:
            detail = match(fx["match_id"])
            sid = detail["competition_id"]
            if sid not in fits:
                rows = league(sid)
                fits[sid] = (rows, model.DixonColes().fit(rows, cutoff),
                             model.DixonColes(l2=0).fit(rows, cutoff))
            rows, dc, unpenalised = fits[sid]
            teams = detail["homeID"], detail["awayID"]
            raw = dc.grid(*teams)
            grid = calibrate.apply_grid(raw, cal)
            odds = detail["odds_comparison"]
            target, n = consensus(odds["FT Result"], ("Home", "Draw", "Away"))
            if not n:
                raise ValueError(f"No comparison for {fx['match_id']}")
            market.append(target)
            variants["published"].append([p["prob"] for p in fx["probabilities"][:3]])
            variants["calibrated"].append(result(grid))
            variants["raw"].append(result(raw))
            variants["no ridge"].append(result(unpenalised.grid(*teams)))
            variants["anchored"].append(result(anchored(grid, odds, fx, weights)))
            if fx["home"] in ("Manchester City", "Hull City"):
                print(fx["home"], "history", [sum(t in (m["homeID"], m["awayID"])
                      for m in rows if m["date_unix"] < cutoff and m["status"] == "complete")
                      for t in teams], "market", target, "raw", result(raw),
                      "no ridge", variants["no ridge"][-1])
    print(len(market), "fixtures")
    for name, preds in variants.items():
        print(name, summary(market, preds))


if __name__ == "__main__":
    audit()
