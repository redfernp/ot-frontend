"""Match page insight: the stats table, the full probability table, and the
reasoning behind a pick.

The comparison table lives in statpack, which is the single source for every
stat we print. This module is the two things that need the score grid itself:
the full probability table, and the reasoning.

The reasoning is generated from the model's own inputs, never written to sound
convincing after the fact. If the numbers do not support a sentence, the
sentence does not appear.
"""
import numpy as np

import model
import extra_markets


def _n(team, key):
    """Accepts a team object or a bare stats dict.

    The pipeline passes the whole team, whose numbers live under "stats". Read
    the object directly and every lookup returns None, which does not raise:
    the sentence just silently disappears. It did, for a while.
    """
    stats = (team or {}).get("stats") or team or {}
    v = stats.get(key)
    return None if v in (None, "", -1) else v


PRICING = {
    "label": "Our price",
    "check": {"label": "Check price at Betfred", "href": "/go/betfred/", "rel": "nofollow",
              "data-affiliate-location": "match-market"},
    "explanation": ("We use the bookmakers' consensus and our own model to estimate how likely "
                    "each outcome is. Our score grid gives us the prices for correct scores "
                    "and combinations in the bet builder."),
}


def price_row(group, selection, p):
    return {"group": group, "selection": selection, "prob": round(float(p), 8),
            "price": round(1 / float(p), 2) if p > 0 else None}


def probability_table(grid, home, away, probs=None):
    """Every market we price, not only the one we tipped.

    Published in full so a reader considering a bet we did not tip can still
    see our number for it. It costs nothing: the grid already holds it.

    Rows name the clubs rather than saying "Home win". A passage of this page
    is read on its own, and a table of odds that never says who is playing is
    a table about nobody.
    """
    g = np.arange(grid.shape[0])
    x, y = np.meshgrid(g, g, indexing="ij")
    tot = x + y
    P = lambda m: float(grid[m].sum())
    out = [
        ("Match result", "%s to win" % home, P(x > y)),
        ("Match result", "Draw", P(x == y)),
        ("Match result", "%s to win" % away, P(x < y)),
        ("Double chance", "%s or draw" % home, P(x >= y)),
        ("Double chance", "%s or draw" % away, P(x <= y)),
        ("Double chance", "Either team to win", P(x != y)),
        ("Both teams to score", "Yes", P((x > 0) & (y > 0))),
        ("Both teams to score", "No", P((x == 0) | (y == 0))),
        ("Win to nil", "%s to win to nil" % home, P((x > y) & (y == 0))),
        ("Win to nil", "%s to win to nil" % away, P((y > x) & (x == 0))),
    ]
    for line in (.5, 1.5, 2.5, 3.5, 4.5):
        out.append(("Total goals", "Over %s goals" % line, P(tot > line)))
        out.append(("Total goals", "Under %s goals" % line, P(tot < line)))
    for n in (1, 2, 3):
        out.append(("Team goals", "%s to score %d+" % (home, n), P(x >= n)))
        out.append(("Team goals", "%s to score %d+" % (away, n), P(y >= n)))
    out.extend(extra_markets.rows(probs or model.markets_from_grid(grid), home, away))
    return [price_row(*row) for row in out]


def rationale(pick, grid, lam_home, lam_away, hs, as_, home, away):
    """Why this pick, stated from the numbers that produced it.

    Deliberately plain. Every sentence is tied to a figure the reader can see
    elsewhere on the page, so nothing here is decoration.
    """
    if pick.get("market") in extra_markets.GROUPS and pick["market"] != "first_team":
        rating = "We give this pick a %.0f%% chance." % (100 * pick["prob"])
        return " ".join(filter(None, (pick.get("stat_line"), rating)))
    parts = ["Our score grid gives %s %.2f expected goals and %s %.2f."
             % (home, lam_home, away, lam_away)]

    xh, xa = _n(hs, "xg_for_avg_home"), _n(as_, "xg_for_avg_away")
    dh, da = _n(hs, "xg_against_avg_home"), _n(as_, "xg_against_avg_away")
    if None not in (xh, xa, dh, da):
        parts.append(
            "On expected goals, %s create %.2f a game at home against the %.2f "
            "%s concede away; the other way round it is %.2f against %.2f."
            % (home, xh, da, away, xa, dh))

    label, prob = pick["label"], pick["prob"]
    parts.append("That puts %s at %.0f%%." % (label, 100 * prob))

    # The caveat goes on every tip, because it is true of every tip. Stated
    # once and plainly: a line that apologises for the model reads worse than
    # the risk it is disclosing.
    parts.append(
        "No model calls a football match with certainty, and we will not "
        "pretend otherwise. Our number for every other market is further down "
        "the page, so you can weigh this pick against your own read of the "
        "game.")
    return " ".join(parts)
