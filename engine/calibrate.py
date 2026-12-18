"""Correcting the model's confidence, at the one place it cannot leak.

The problem. Measured over 3,300 walk-forward predictions the model said 45.5%
and 45.5% happened, which looks perfect. Inside that average it ran
overconfident above 50% (said 64.8, got 60.1) and underconfident below 20%
(said 16.0, got 21.6). The two errors cancel in the mean and do real damage at
the ends. It matters here more than in a model that only picks bets, because
this site publishes a fair price for every market, and a fair price is 1/p. An
overconfident probability prints a price that is too short, so a reader
following our own stated rule would take bad value on favourites, which is
exactly where most people bet.

The first attempt corrected each published probability on its own (Platt
scaling). It fixed the calibration and broke the arithmetic, in a way worth
recording because the failure is general. Probabilities on this site are not
independent numbers: they are all regions of one grid of scorelines. Map them
one at a time and over 2.5 plus under 2.5 stop adding up to one, the three
match-result outcomes need renormalising back to one, and the renormalisation
quietly puts the match-result rows on a different footing from everything else.
The bet builder found it immediately: "Hull City to win" came out at 41.0%
while "Hull City to win and Hull City to score 1+", which is the same event,
came out at 43.4%. Adding a leg made the bet more likely. No reader should ever
see that, and no amount of patching the display would have fixed the cause.

So the correction is applied to the grid instead, before a single market is
read off it:

    G'(x, y)  proportional to  G(x, y) ** alpha

One parameter. Below one it flattens the distribution, which is precisely what
overconfidence needs; above one it sharpens it. Because every market, every
double chance, every bet builder combination is a sum of cells of G', they all
inherit the correction and they all stay consistent with each other by
construction. Complements add to one, the three match-result outcomes add to
one, and adding a leg can only ever make a bet less likely. None of that has to
be enforced anywhere, which is the point: it cannot be got wrong later.

alpha is fitted by maximum likelihood on the scorelines that actually happened,
in matches played strictly before the day it is used on.
"""
import json
import math
import os

import numpy as np
from scipy.optimize import minimize_scalar

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, "data", "calibration.json")

TINY = 1e-12
MIN_FIT = 150          # settled matches before a correction is worth fitting
BOUNDS = (0.25, 2.0)   # outside this it is not calibrating, it is panicking


def temper(grid, alpha):
    """G ** alpha, renormalised. alpha of 1, or no alpha, changes nothing."""
    if alpha is None or abs(alpha - 1.0) < 1e-9:
        return grid
    g = np.asarray(grid, dtype=float)
    # Done in logs: cells in the far corner of the grid are small enough that
    # raising them to a power directly loses them to underflow.
    log_g = np.log(np.maximum(g, TINY)) * alpha
    log_g -= log_g.max()
    out = np.exp(log_g)
    total = out.sum()
    return out / total if total > 0 else g


def fit(samples, min_n=MIN_FIT):
    """Fit alpha on [(grid, home goals, away goals), ...] already played.

    Returns None when there is not enough settled history, which is the right
    answer early in a season: no correction beats one invented from a handful
    of results.
    """
    if samples is None or len(samples) < min_n:
        return None

    logs, cells = [], []
    for grid, hg, ag in samples:
        g = np.asarray(grid, dtype=float)
        n = g.shape[0]
        x, y = min(int(hg), n - 1), min(int(ag), n - 1)
        logs.append(np.log(np.maximum(g, TINY)).reshape(-1))
        cells.append(x * n + y)
    logs = np.array(logs)
    cells = np.array(cells)
    observed = logs[np.arange(len(cells)), cells]

    def nll(alpha):
        scaled = logs * alpha
        # log-sum-exp per match, so the normaliser is computed without ever
        # leaving log space.
        peak = scaled.max(axis=1, keepdims=True)
        norm = peak[:, 0] + np.log(np.exp(scaled - peak).sum(axis=1))
        return float(-(observed * alpha - norm).sum())

    res = minimize_scalar(nll, bounds=BOUNDS, method="bounded")
    if not res.success or not np.isfinite(res.x):
        return None
    return {"alpha": float(res.x), "n": int(len(samples))}


def alpha_of(params):
    """The number to temper by, or None when there is no correction yet."""
    if not params:
        return None
    a = params.get("alpha")
    return float(a) if a else None


def apply_grid(grid, params):
    """The only place the correction is applied. Everything else reads this."""
    return temper(grid, alpha_of(params))


def save(params, path=PATH):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(params, fh, indent=1, sort_keys=True)
        fh.write("\n")


def load(path=PATH):
    try:
        with open(path, encoding="utf-8") as fh:
            params = json.load(fh)
    except (OSError, ValueError):
        return None
    return params if isinstance(params, dict) and params.get("alpha") else None


def describe(params):
    """One line for a human, with no parameter in it."""
    a = alpha_of(params)
    if a is None:
        return "No confidence correction applied: not enough settled history yet."
    direction = "less confident" if a < 1 else "more confident"
    return ("Scoreline probabilities are made %s, from a correction fitted on "
            "%d settled matches." % (direction, params.get("n", 0)))


def reliability(pairs, bands):
    """Observed against predicted, in bands. Used for the published table."""
    rows = []
    for lo, hi in bands:
        band = [(p, w) for p, w in pairs if lo <= 100 * p < hi]
        if not band:
            continue
        pred = 100.0 * sum(p for p, _ in band) / len(band)
        act = 100.0 * sum(w for _, w in band) / len(band)
        rows.append({"band": "%d-%d%%" % (lo, min(hi, 100)), "n": len(band),
                     "predicted": round(pred, 1), "actual": round(act, 1),
                     "gap": round(act - pred, 1)})
    return rows


def rms(rows):
    n = sum(r["n"] for r in rows)
    if not n:
        return None
    return round(math.sqrt(sum(r["gap"] ** 2 * r["n"] for r in rows) / n), 2)
