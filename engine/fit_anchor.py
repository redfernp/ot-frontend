"""Fit one monotone weight curve to result and total log losses."""
import datetime

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit, logit

import market_anchor as anchor


def sample(fx, grid, odds, tier):
    ft, total, nf, nt = anchor.targets(odds)
    if not nf or not nt:
        return None
    h, a = fx["homeGoalCount"], fx["awayGoalCount"]
    return (fx["date_unix"], tier, nf, nt, [h > a, h == a, h < a], h + a < 2.5,
            ft, total, anchor.result(grid), grid[anchor.UNDER].sum())


def arrays(rows):
    ts, tier, nf, nt, won, under, ft, total, model, mu = map(np.array, zip(*rows))
    # For the binary total, evaluate the probability of the observed side.
    features = np.array([[anchor.features(n, t) for n, t in zip(counts, tier)]
                         for counts in (nf, nt)])
    market = np.column_stack((ft, np.where(under, total, 1-total)))
    raw = np.column_stack((model, np.where(under, mu, 1-mu)))
    return ts, features, logit(market), logit(raw)-logit(market), won


def loss(params, data, weights, report=False):
    _, features, base, delta, won = data
    k, u = features @ params
    p = expit(base + delta * np.column_stack((k, k, k, u)))
    result = p[:, :3] / p[:, :3].sum(axis=1, keepdims=True)
    total = p[:, 3]
    losses = -np.log(result[won]), -np.log(total)
    if report:
        return dict(n=len(total), result_log=float(losses[0].mean()),
                    total_log=float(losses[1].mean()),
                    result_brier=float(((result-won.astype(float))**2).sum(axis=1).mean()),
                    total_brier=float(((1-total)**2).mean()))
    # Derivative of log(sigmoid(z)) including the 1x2 normaliser.
    d = (1-p)*delta
    grad = ((result-won)*d[:, :3]).sum(axis=1), -d[:, 3]
    return (losses[0]+losses[1]) @ weights, sum((g*weights) @ x for g, x in zip(grad, features))


def fit(data, weights=None):
    if weights is None:
        weights = np.ones(len(data[0]))
    res = minimize(loss, np.zeros(3), args=(data, weights / weights.sum()), jac=True,
                   method="SLSQP", bounds=[(0, 1)]*3,
                   constraints={"type": "ineq", "fun": lambda b: 1-b.sum()},
                   options={"ftol": 1e-12})
    if not res.success:
        raise ValueError(res.message)
    return res.x


def evaluate(rows, cutoff, repeats=1000):
    split = datetime.datetime.fromisoformat(cutoff).replace(tzinfo=datetime.UTC).timestamp()
    train = arrays([r for r in rows if r[0] < split])
    test = arrays([r for r in rows if r[0] >= split])
    early = fit(train)
    data = arrays(rows)
    live = fit(data)
    # Resample UTC match dates, keeping both markets and same-day games together.
    rng = np.random.default_rng(42)
    days, index = np.unique(data[0] // 86400, return_inverse=True)
    draws = np.array([fit(data, np.bincount(rng.integers(len(days), size=len(days)),
                                            minlength=len(days))[index]) for _ in range(repeats)])
    segments = {}
    for tier in (1, 2):
        for n in (3, 6, 10):
            x = anchor.features(n, tier)
            segments[f"tier{tier}_books{n}"] = dict(
                k=float(live @ x), ci95=np.percentile(draws @ x, [2.5, 97.5]).tolist())
    counts = np.array([r[2:4] for r in rows])
    return dict(n=len(rows), coefficients=live.tolist(), segments=segments,
                books_thin_medium_deep=[v.sum(axis=0).tolist() for v in
                                        (counts <= 3, (counts > 3) & (counts < 10), counts >= 10)],
                bootstrap_dates=len(days), bootstrap_repeats=repeats,
                holdout_start=cutoff, training_n=len(train[0]), training_coefficients=early.tolist(),
                holdout={name: loss(b, test, None, True) for name, b in
                         (("market", [0, 0, 0]), ("blend", early), ("model", [1, 0, 0]))})
