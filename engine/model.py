"""Score-probability grid, Dixon-Coles.

One grid per match. Every market we publish is read off that same grid, so the
tips can never contradict each other: if the model says under 2.5, it cannot
also be saying both teams to score at a probability that implies three goals.

The fit is time-weighted maximum likelihood over matches already played. It
never sees a result it is being asked to predict, which is the whole point when
backtesting: end-of-season team stats would leak the answer.
"""
import numpy as np
from scipy.optimize import minimize
from scipy.stats import poisson

MAXG = 10          # goals per side in the grid, 0..10 covers everything real
RHO_BOUND = 0.25   # Dixon-Coles low-score correction, kept in a sane range

# Half life of about 140 days. Recent form counts for more, but not so much
# that a single bad week rewrites a team's rating.
DEFAULT_XI = 0.005

# Ridge shrinkage towards the league average. Without it, a handful of matches
# is enough to give a team an extreme rating, which is what made the model
# overconfident in the 2025/26 backtest. Value chosen by sweep, see README.
DEFAULT_L2 = 4.0


def _tau(x, y, lam, mu, rho):
    """Dixon-Coles correction. Independent Poisson understates 0-0 and 1-1."""
    t = np.ones_like(lam, dtype=float)
    t = np.where((x == 0) & (y == 0), 1.0 - lam * mu * rho, t)
    t = np.where((x == 0) & (y == 1), 1.0 + lam * rho, t)
    t = np.where((x == 1) & (y == 0), 1.0 + mu * rho, t)
    t = np.where((x == 1) & (y == 1), 1.0 - rho, t)
    return t


class DixonColes:
    def __init__(self, xi=DEFAULT_XI, l2=DEFAULT_L2):
        self.xi = xi
        self.l2 = l2
        self.teams = []
        self.index = {}
        self.params = None

    def fit(self, matches, as_of_unix):
        """matches: dicts with homeID, awayID, homeGoalCount, awayGoalCount, date_unix.
        Only matches strictly before as_of_unix are used."""
        hist = [m for m in matches
                if m["date_unix"] < as_of_unix and m.get("status") == "complete"
                and m.get("homeGoalCount") is not None
                and m.get("awayGoalCount") is not None]
        if len(hist) < 40:
            raise ValueError("not enough history to fit: %d matches" % len(hist))

        self.teams = sorted({m["homeID"] for m in hist} | {m["awayID"] for m in hist})
        self.index = {t: i for i, t in enumerate(self.teams)}
        n = len(self.teams)

        hi = np.array([self.index[m["homeID"]] for m in hist])
        ai = np.array([self.index[m["awayID"]] for m in hist])
        hg = np.array([m["homeGoalCount"] for m in hist], dtype=float)
        ag = np.array([m["awayGoalCount"] for m in hist], dtype=float)
        days = (as_of_unix - np.array([m["date_unix"] for m in hist])) / 86400.0
        w = np.exp(-self.xi * days)

        def nll(p):
            atk = p[:n]
            dfn = p[n:2 * n]
            gamma, rho = p[2 * n], p[2 * n + 1]
            # Attack is only identified up to a constant, so centre it.
            atk = atk - atk.mean()
            lam = np.exp(atk[hi] - dfn[ai] + gamma)
            mu = np.exp(atk[ai] - dfn[hi])
            tau = _tau(hg, ag, lam, mu, rho)
            tau = np.clip(tau, 1e-10, None)
            ll = (np.log(tau)
                  + poisson.logpmf(hg, lam)
                  + poisson.logpmf(ag, mu))
            pen = self.l2 * float(np.sum(atk ** 2) + np.sum(dfn ** 2))
            return -float(np.sum(w * ll)) + pen

        x0 = np.concatenate([np.zeros(n), np.zeros(n), [0.25], [-0.05]])
        bounds = [(-3, 3)] * (2 * n) + [(-1, 1), (-RHO_BOUND, RHO_BOUND)]
        res = minimize(nll, x0, method="L-BFGS-B", bounds=bounds,
                       options={"maxiter": 500})
        p = res.x.copy()
        p[:n] = p[:n] - p[:n].mean()
        self.params = p
        return self

    def lambdas(self, home_id, away_id):
        if home_id not in self.index or away_id not in self.index:
            return None
        n = len(self.teams)
        p = self.params
        atk, dfn = p[:n], p[n:2 * n]
        gamma = p[2 * n]
        h, a = self.index[home_id], self.index[away_id]
        return (float(np.exp(atk[h] - dfn[a] + gamma)),
                float(np.exp(atk[a] - dfn[h])))

    def rho(self):
        return float(self.params[2 * len(self.teams) + 1])

    def grid(self, home_id, away_id):
        lams = self.lambdas(home_id, away_id)
        if lams is None:
            return None
        return score_grid(lams[0], lams[1], self.rho())


def score_grid(lam, mu, rho=0.0):
    """Joint probability of every scoreline, rows = home goals."""
    g = np.arange(MAXG + 1)
    ph = poisson.pmf(g, lam)[:, None]
    pa = poisson.pmf(g, mu)[None, :]
    m = ph * pa
    x, y = np.meshgrid(g, g, indexing="ij")
    m = m * _tau(x, y, np.full_like(m, lam), np.full_like(m, mu), rho)
    return m / m.sum()


def expected_goals(m):
    """Mean goals for each side, read off a grid.

    Taken from the grid rather than from the fitted rates because the grid is
    what every other number on the page comes from, and a correction applied
    to it would otherwise leave the projected score quoting the uncorrected
    distribution.
    """
    g = np.arange(m.shape[0])
    return float((m.sum(axis=1) * g).sum()), float((m.sum(axis=0) * g).sum())


def markets_from_grid(m):
    """Every market we price, read off one grid. Keys match the settlement
    module's market names so a pick can go straight into the ledger."""
    g = np.arange(MAXG + 1)
    x, y = np.meshgrid(g, g, indexing="ij")
    tot = x + y
    out = {
        ("1x2", "home", None): float(m[x > y].sum()),
        ("1x2", "draw", None): float(m[x == y].sum()),
        ("1x2", "away", None): float(m[x < y].sum()),
        ("btts", "yes", None): float(m[(x > 0) & (y > 0)].sum()),
        ("btts", "no", None): float(m[(x == 0) | (y == 0)].sum()),
        ("double_chance", "1X", None): float(m[x >= y].sum()),
        ("double_chance", "X2", None): float(m[x <= y].sum()),
        ("double_chance", "12", None): float(m[x != y].sum()),
    }
    out["win_to_nil", "home", None] = float(m[(x > 0) & (y == 0)].sum())
    out["win_to_nil", "away", None] = float(m[(y > 0) & (x == 0)].sum())
    # Exchangeable goal order conditional on the final score.
    out["first_team", "home", None] = float((m * x / np.maximum(tot, 1)).sum())
    out["first_team", "away", None] = float((m * y / np.maximum(tot, 1)).sum())
    out["first_team", "none", None] = float(m[0, 0])
    for line in (.5, 1.5, 2.5, 3.5, 4.5):
        out[("goals", "over", line)] = float(m[tot > line].sum())
        out[("goals", "under", line)] = float(m[tot < line].sum())
    return out


def correct_scores(m, top=None):
    """Scorelines by probability, most likely first."""
    out = []
    for i in range(m.shape[0]):
        for j in range(m.shape[1]):
            out.append(("%d-%d" % (i, j), float(m[i, j])))
    out.sort(key=lambda t: t[1], reverse=True)
    return out[:top] if top else out
