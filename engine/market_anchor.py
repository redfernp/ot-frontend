"""Margin-free market targets and grid marginals."""
import json
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.special import expit, logit

import model


def consensus(group, names):
    """Average decimal prices over complete books, then remove the margin."""
    if not isinstance(group, dict) or not all(isinstance(group.get(k), dict) for k in names):
        return None, 0
    quotes = []
    for book in sorted(set.intersection(*(set(group[k]) for k in names))):
        try:
            row = [float(group[k][book]) for k in names]
        except (ValueError, TypeError):
            continue
        if all(np.isfinite(v) and v > 1 for v in row):
            quotes.append(row)
    if not quotes:
        return None, 0
    implied = 1 / np.mean(quotes, axis=0)
    return implied / implied.sum(), len(quotes)


def result(grid):
    return np.array([np.tril(grid, -1).sum(), grid.trace(), np.triu(grid, 1).sum()])


HOME, AWAY = np.indices((model.MAXG + 1,) * 2)
UNDER = HOME + AWAY < 2.5
OUTCOME = np.sign(AWAY - HOME) + 1


def targets(odds):
    odds = odds if isinstance(odds, dict) else {}
    ft, nf = consensus(odds.get("FT Result"), ("Home", "Draw", "Away"))
    goals, nt = consensus(odds.get("Goals Over/Under"), ("Under 2.5", "Over 2.5"))
    return ft, goals[0] if nt else None, nf, nt


def features(books, tier):
    # The calibrated indicator is binary: all competitions outside tier 1.
    return np.array([1., min(1., max(0., (10-books)/7)), float(tier >= 2)])


def load():
    path = Path(__file__).parent / "data" / "anchor.json"
    return np.array(json.loads(path.read_text(encoding="utf8"))["coefficients"])


def _joint(ft, under):
    """Fit the three independent constraints on a valid Dixon-Coles grid."""
    def grid(params):
        h, a, r = params
        # Scale the signed rho parameter so all four corrected cells stay positive.
        limit = 1 / (h*a) if r > 0 else 1 / max(h, a)
        return model.score_grid(h, a, r * min(model.RHO_BOUND, limit))

    def residual(params):
        g = grid(params)
        return np.append(result(g) - ft, g[UNDER].sum() - under)

    fit = least_squares(residual, [1.4, 1.2, 0.], bounds=([.01, .01, -.999],
                                                            [9., 9., .999]),
                        gtol=1e-12, ftol=1e-12, xtol=1e-12)
    g = grid(fit.x)
    # Some prices require a rho beyond its bound. Rake the two margins
    # while preserving relative score probabilities within each intersection.
    for _ in range(200):
        if max(abs(result(g) - ft).max(), abs(g[UNDER].sum() - under)) < 1e-10:
            return g
        g *= (ft / result(g))[OUTCOME]
        u = g[UNDER].sum()
        g[UNDER] *= under / u
        g[~UNDER] *= (1 - under) / (1 - u)
    raise ValueError("Could not reconcile result and total probabilities")


def apply(grid, odds, tier, coefficients):
    """Blend quoted selections, then reconstruct one grid for all downstream uses."""
    ft, under, nf, nt = targets(odds)

    def weight(n):
        return float(np.clip(features(n, tier) @ coefficients, 0, 1)) if n else 1.

    k, u = weight(nf), weight(nt)
    info = dict(result_books=nf, total_books=nt, result_k=k, total_k=u)
    if k == u == 1:
        return grid, info

    def blend(target, predicted, w):
        if w == 1:
            return predicted
        return expit((1-w)*logit(target) + w*logit(predicted))

    ft = blend(ft, result(grid), k)
    under = blend(under, grid[UNDER].sum(), u)
    return _joint(ft / ft.sum(), under), info
