"""Bet builder suggestions, priced off the joint score grid.

Published builders use score legs only. The interactive builder can add one
separately priced corner selection after evaluating the score legs.
Most tipster sites price a builder by multiplying the legs together as if they
were independent. That is wrong, and not by a little: on a real grid, "under 3.5
goals and both teams to score" comes out 44% more likely under naive
multiplication than it actually is.

Reading the combination straight off the joint grid handles correlation for
free, because every leg is a region of the same distribution.

We show our own price for the combination. The feed carries no builder
quotes, so we track strike rate only.
"""
import itertools
import json

import numpy as np

import extra_markets
import model

# Legs are regions of the grid. Draw is left out: builders are built around a
# team, and "draw and over 2.5" is not a bet anyone asks for.
LEG_SPECS = [
    ("1x2", "home", None, lambda x, y, t: x > y),
    ("1x2", "away", None, lambda x, y, t: x < y),
    ("double_chance", "1X", None, lambda x, y, t: x >= y),
    ("double_chance", "X2", None, lambda x, y, t: x <= y),
    ("btts", "yes", None, lambda x, y, t: (x > 0) & (y > 0)),
    ("btts", "no", None, lambda x, y, t: (x == 0) | (y == 0)),
    ("goals", "over", 1.5, lambda x, y, t: t > 1.5),
    ("goals", "under", 1.5, lambda x, y, t: t < 1.5),
    ("goals", "over", 2.5, lambda x, y, t: t > 2.5),
    ("goals", "under", 2.5, lambda x, y, t: t < 2.5),
    ("goals", "over", 3.5, lambda x, y, t: t > 3.5),
    ("goals", "under", 3.5, lambda x, y, t: t < 3.5),
    ("win_to_nil", "home", None, lambda x, y, t: (x > y) & (y == 0)),
    ("win_to_nil", "away", None, lambda x, y, t: (y > x) & (x == 0)),
    ("team_score", "home", 1, lambda x, y, t: x >= 1),
    ("team_score", "home", 2, lambda x, y, t: x >= 2),
    ("team_score", "away", 1, lambda x, y, t: y >= 1),
    ("team_score", "away", 2, lambda x, y, t: y >= 2),
    ("team_total", "home_under", 1.5, lambda x, y, t: x < 1.5),
    ("team_total", "home_over", 1.5, lambda x, y, t: x > 1.5),
    ("team_total", "away_under", 1.5, lambda x, y, t: y < 1.5),
    ("team_total", "away_over", 1.5, lambda x, y, t: y > 1.5),
    ("winning_margin", "home", 2, lambda x, y, t: x - y >= 2),
    ("winning_margin", "home", 3, lambda x, y, t: x - y >= 3),
    ("winning_margin", "away", 2, lambda x, y, t: y - x >= 2),
    ("winning_margin", "away", 3, lambda x, y, t: y - x >= 3),
    ("goal_range", "0-1", None, lambda x, y, t: t <= 1),
    ("goal_range", "2-3", None, lambda x, y, t: (t >= 2) & (t <= 3)),
    ("goal_range", "4+", None, lambda x, y, t: t >= 4),
    ("team_total", "home_under", 0.5, lambda x, y, t: x < 0.5),
    ("team_total", "away_under", 0.5, lambda x, y, t: y < 0.5),
    ("team_total", "home_under", 2.5, lambda x, y, t: x < 2.5),
    ("team_total", "away_under", 2.5, lambda x, y, t: y < 2.5),
]

# Odd/even is deliberately absent too. It survives the dead-leg test because it
# is near 50/50 and uncorrelated with everything, which is exactly the problem:
# it lengthens the price while carrying no football reasoning we could put in
# front of a reader. That is the "added a leg to boost the odds" that every
# bet builder guide warns against.
#
# Draw no bet is deliberately absent. It can void, and a voided leg voids the
# whole builder under our settlement rule, so it would quietly cost us bets.

# A builder is worth building between about 2.5 and 6.0. Wider than that and we
# are either publishing a 1.94 shot nobody would call a builder, or a lottery.
MIN_JOINT = 0.167       # fair price 6.0
MAX_JOINT = 0.40        # fair price 2.5
MIN_LEG_PROB = 0.25     # no leg we would not defend on its own

# Every leg must earn its place. A leg that is almost certain GIVEN the other
# legs adds nothing to the price and only adds a way to lose. The worst case is
# a leg the others logically imply: both teams to score already guarantees two
# goals, so adding "over 1.5 goals" to it moved the price by exactly 0.00 while
# making a two-leg bet look like a three-leg one.
MAX_CONDITIONAL = 0.90

# Legs are grouped, not just deduplicated by market. Double chance subsumes the
# match result, so "United to win" plus "United or draw" is not a two-leg
# builder, it is one leg with a second that adds nothing. Allowing it produced
# fake correlation gains of +96%.
# Grouped by what the leg is really about, not by market name. Team markets
# group by side, so "home to score 2+" and "away under 1.5" can sit in the same
# builder while two home-team legs cannot.
_GROUPS = {"1x2": "result", "double_chance": "result", "win_to_nil": "result",
           "winning_margin": "result", "goal_range": "goals",
           "btts": "btts", "goals": "goals", "odd_even": "goals"}


def group_of(leg):
    m, s = leg["market"], leg["selection"]
    if m in ("team_score", "team_total"):
        return "team_home" if s.startswith("home") else "team_away"
    return _GROUPS[m]


def _masks(grid):
    g = np.arange(grid.shape[0])
    x, y = np.meshgrid(g, g, indexing="ij")
    return x, y, x + y


def legs_for(grid):
    x, y, tot = _masks(grid)
    out = []
    for market, selection, line, fn in LEG_SPECS:
        mask = fn(x, y, tot)
        p = float(grid[mask].sum())
        if p >= MIN_LEG_PROB:
            out.append({"market": market, "selection": selection, "line": line,
                        "p": p, "mask": mask})
    return out


def label(leg, home, away):
    m, s, line = leg["market"], leg["selection"], leg["line"]
    if m == "1x2":
        return "%s to win" % (home if s == "home" else away)
    if m == "double_chance":
        return "%s or draw" % (home if s == "1X" else away)
    if m == "btts":
        return "Both teams to score" if s == "yes" else "Both teams to score: no"
    if m == "goals":
        return "%s %s goals" % (s.capitalize(), line)
    if m == "winning_margin":
        return "%s to win by %d or more goals" % (home if s == "home" else away, line)
    if m == "goal_range":
        return {"0-1": "0 to 1 goals", "2-3": "2 to 3 goals", "4+": "4 or more goals"}[s]
    if m == "odd_even":
        return "%s total goals" % s.capitalize()
    if m == "win_to_nil":
        return "%s to win to nil" % (home if s == "home" else away)
    if m == "team_score":
        return "%s to score %d+" % (home if s == "home" else away, line)
    if m == "team_total":
        side, direction = s.split("_")
        return "%s %s %s goals" % (home if side == "home" else away,
                                   direction, line)
    return "%s %s" % (m, s)


def build(grid, home, away, max_legs=3, top=3):
    """Best builders for one match, the ones correlation most favours first."""
    # Keep one published candidate per event. For example, 4+ goals and
    # over 3.5 have identical masks. The interactive builder offers both.
    unique = {}
    for leg in legs_for(grid):
        unique.setdefault(leg["mask"].tobytes(), leg)
    legs = list(unique.values())
    found = []
    for size in (2, max_legs) if max_legs > 2 else (2,):
        for combo in itertools.combinations(legs, size):
            # One leg per group: at most a result leg, a goals leg and a both
            # teams to score leg, which is what a real builder looks like.
            if len({group_of(c) for c in combo}) != size:
                continue
            mask = combo[0]["mask"]
            for c in combo[1:]:
                mask = mask & c["mask"]
            joint = float(grid[mask].sum())
            if not (MIN_JOINT <= joint <= MAX_JOINT):
                continue
            # Conditional test: drop each leg in turn and see what it was worth.
            dead = False
            marginals = []
            for i in range(size):
                rest = [c for j, c in enumerate(combo) if j != i]
                m = rest[0]["mask"]
                for c in rest[1:]:
                    m = m & c["mask"]
                without = float(grid[m].sum())
                cond = joint / without if without > 0 else 1.0
                if cond > MAX_CONDITIONAL:
                    dead = True
                    break
                marginals.append(round(1.0 / joint - 1.0 / without, 2))
            if dead:
                continue
            naive = float(np.prod([c["p"] for c in combo]))
            found.append({
                "legs": [{"market": c["market"], "selection": c["selection"],
                          "line": c["line"], "label": label(c, home, away),
                          "p": round(c["p"], 4)} for c in combo],
                "joint_prob": round(joint, 4),
                "naive_prob": round(naive, 4),
                # How wrong multiplying the legs would have been. Positive means
                # the combination is likelier than it looks, negative means the
                # popular-looking builder is worse than it looks.
                "correlation_effect": round(100.0 * (joint - naive) / naive, 1),
                "fair_price": round(1.0 / joint, 2),
                # What each leg adds to the price, so the page can show that
                # every leg is pulling its weight.
                "leg_price_added": marginals,
            })
    # Rank by what a reader would actually build: a team to win, then more legs,
    # then likelihood. Ranking by correlation instead returned the same both
    # teams to score plus goals pair in every match, because those are always
    # the most correlated. Correlation is the explanation on the page, not the
    # selection rule.
    def rank(b):
        # Prefer an outright win over double chance: "or draw" always scores
        # higher on probability, so without this every builder leads with it,
        # which is not how anyone builds one.
        outright = any(l["market"] == "1x2" for l in b["legs"])
        has_result = any(group_of(l) == "result" for l in b["legs"])
        return (outright, has_result, len(b["legs"]), b["joint_prob"])

    found.sort(key=rank, reverse=True)
    picked, seen = [], set()
    for b in found:
        key = frozenset((l["market"], l["selection"], str(l["line"])) for l in b["legs"])
        if key in seen:
            continue
        seen.add(key)
        picked.append(b)
        if len(picked) >= top:
            break
    return picked


# ---------------------------------------------------------------------------
# The reader's own builder.
#
# Everything above picks builders for people. This part hands them the same
# machinery: the joint grid goes to the browser, and any combination of legs is
# priced exactly in the page, with no request back to us.
#
# Shipping the grid rather than a list of pre-priced combinations is the whole
# trick. Twenty-four legs make over sixteen million combinations, which cannot
# be precomputed, but every one of them is a region of the same 11 by 11 grid,
# so the browser can add up the cells that satisfy all the chosen legs and get
# the exact answer. Multiplying the legs together, which is what almost every
# site publishing builder odds does, is wrong whenever the legs are correlated,
# and in a single football match they always are.

WEB_SCALE = 1000000      # grid cells shipped as integer parts per million


def web_legs(home, away):
    """Leg definitions for the in-page builder, with a spec the page can test.

    Only full-time score legs belong here. Corner legs carry their own
    margin-free probability and never enter the score grid.
    """
    legs = []

    def add(group, label, spec, row=None, slip=None):
        # label reads under its own heading in the list of legs; slip has to
        # stand on its own in the bet slip, where "Yes" means nothing.
        leg = {"id": "l%d" % len(legs), "group": group,
               "label": label, "slip": slip or label, "spec": spec}
        # Which row of the published probability table this leg is, where it is
        # one. A leg ticked on its own must read exactly what that table says,
        # or the page is quoting two different numbers for the same bet.
        if row:
            leg["row"] = list(row)
        legs.append(leg)

    add("Match result", "%s to win" % home, {"k": "res", "v": "h"},
        ("Match result", "Home win"))
    add("Match result", "Draw", {"k": "res", "v": "d"},
        ("Match result", "Draw"), "The match to end level"),
    add("Match result", "%s to win" % away, {"k": "res", "v": "a"},
        ("Match result", "Away win"))

    add("Double chance", "%s or draw" % home, {"k": "dc", "v": "1X"},
        ("Double chance", "Home or draw"))
    add("Double chance", "%s or draw" % away, {"k": "dc", "v": "X2"},
        ("Double chance", "Away or draw"))
    add("Double chance", "Either team to win", {"k": "dc", "v": "12"},
        None, "Either team to win (no draw)")

    add("Both teams to score", "Yes", {"k": "btts", "v": 1},
        ("Both teams to score", "Yes"), "Both teams to score")
    add("Both teams to score", "No", {"k": "btts", "v": 0},
        ("Both teams to score", "No"), "Both teams not to score")

    for line in (1.5, 2.5, 3.5, 4.5):
        add("Total goals", "Over %s" % line, {"k": "tot", "o": 1, "n": line},
            ("Total goals", "Over %s" % line), "Over %s goals" % line)
        add("Total goals", "Under %s" % line, {"k": "tot", "o": 0, "n": line},
            ("Total goals", "Under %s" % line), "Under %s goals" % line)

    for side, name, word in (("h", home, "Home"), ("a", away, "Away")):
        for n in (1, 2, 3):
            add("Team goals", "%s to score %d+" % (name, n),
                {"k": "tm", "s": side, "o": 1, "n": n - 0.5},
                ("Team goals", "%s to score %d+" % (word, n)))

    add("Clean sheets", "%s to keep a clean sheet" % home, {"k": "cs", "s": "h"})
    add("Clean sheets", "%s to keep a clean sheet" % away, {"k": "cs", "s": "a"})
    add("Clean sheets", "%s to win to nil" % home, {"k": "wtn", "s": "h"},
        ("Win to nil", "Home"))
    add("Clean sheets", "%s to win to nil" % away, {"k": "wtn", "s": "a"},
        ("Win to nil", "Away"))
    for side, name in (("h", home), ("a", away)):
        for margin in (2, 3):
            add("Winning margin", f"{name} to win by {margin} or more goals",
                {"k": "margin", "s": side, "n": margin})

    for low, high, text in ((0, 1, "0 to 1"), (2, 3, "2 to 3"), (4, None, "4 or more")):
        spec = {"k": "range", "n": low}
        if high is not None:
            spec["max"] = high
        add("Goal ranges", f"{text} goals", spec)

    for side, name in (("h", home), ("a", away)):
        for line in (0.5, 2.5):
            add("Team goals", f"{name} under {line} goals",
                {"k": "tm", "s": side, "o": 0, "n": line})
    return legs


def _region(grid, *specs):
    """Probability that every given leg holds, read straight off the grid.

    Several legs are one call rather than a product, because a product is the
    error this module exists to avoid.
    """
    mask = None
    for spec in specs:
        m = _mask(grid, spec)
        if m is None:
            return 0.0
        mask = m if mask is None else (mask & m)
    return float(grid[mask].sum()) if mask is not None else 0.0


def _mask(grid, spec):
    n = grid.shape[0]
    g = np.arange(n)
    x, y = np.meshgrid(g, g, indexing="ij")
    t = x + y
    k = spec["k"]
    if k == "res":
        m = x > y if spec["v"] == "h" else (x == y if spec["v"] == "d" else x < y)
    elif k == "dc":
        m = x >= y if spec["v"] == "1X" else (x <= y if spec["v"] == "X2" else x != y)
    elif k == "btts":
        m = ((x > 0) & (y > 0)) if spec["v"] else ((x == 0) | (y == 0))
    elif k == "tot":
        m = t > spec["n"] if spec["o"] else t < spec["n"]
    elif k == "margin":
        m = (x - y if spec["s"] == "h" else y - x) >= spec["n"]
    elif k == "range":
        m = t >= spec["n"]
        if "max" in spec:
            m &= t <= spec["max"]
    elif k == "tm":
        side = x if spec["s"] == "h" else y
        m = side > spec["n"] if spec["o"] else side < spec["n"]
    elif k == "cs":
        m = (y == 0) if spec["s"] == "h" else (x == 0)
    elif k == "wtn":
        m = ((x > y) & (y == 0)) if spec["s"] == "h" else ((y > x) & (x == 0))
    else:
        return None
    return m


# Shapes people actually build, as pairs of leg ids resolved at run time. The
# page prints the few of these whose legs pull on each other hardest, because a
# worked example with a number in it is worth more than another paragraph
# explaining that correlation exists.
EXAMPLE_SHAPES = [
    ({"k": "res", "v": "h"}, {"k": "tot", "o": 1, "n": 2.5}),
    ({"k": "res", "v": "h"}, {"k": "tot", "o": 0, "n": 3.5}),
    ({"k": "res", "v": "a"}, {"k": "tot", "o": 1, "n": 2.5}),
    ({"k": "res", "v": "a"}, {"k": "tot", "o": 0, "n": 3.5}),
    ({"k": "btts", "v": 1}, {"k": "tot", "o": 1, "n": 2.5}),
    ({"k": "btts", "v": 1}, {"k": "tot", "o": 0, "n": 3.5}),
    ({"k": "res", "v": "h"}, {"k": "btts", "v": 1}),
    ({"k": "res", "v": "a"}, {"k": "btts", "v": 1}),
    ({"k": "tot", "o": 1, "n": 1.5}, {"k": "btts", "v": 1}),
]

EXAMPLE_MIN_P = 0.08      # below this it is a novelty, not a builder
EXAMPLE_MAX_P = 0.62      # above this nobody calls it a builder either
EXAMPLE_MIN_DIFF = 0.08   # 8%: smaller than this and there is nothing to show
EXAMPLE_COUNT = 3


def web_examples(grid, legs, count=EXAMPLE_COUNT):
    """Worked combinations, chosen for how wrong multiplying them would be.

    Each one is priced off the joint grid, then against the product of its own
    legs, which is what a site treating them as independent would publish. The
    gap is the whole argument for this page, so it is shown rather than
    asserted.
    """
    g = np.asarray(grid, dtype=float)
    by_spec = {json.dumps(l["spec"], sort_keys=True): l for l in legs}
    out = []
    for shape in EXAMPLE_SHAPES:
        chosen = [by_spec.get(json.dumps(sp, sort_keys=True)) for sp in shape]
        if any(c is None for c in chosen):
            continue
        joint = _region(g, chosen[0]["spec"], *[c["spec"] for c in chosen[1:]])
        if not EXAMPLE_MIN_P <= joint <= EXAMPLE_MAX_P:
            continue
        naive = 1.0
        for c in chosen:
            naive *= c["p"]
        if naive <= 0:
            continue
        diff = naive / joint - 1.0
        if abs(diff) < EXAMPLE_MIN_DIFF:
            continue
        out.append({
            "legs": [c["slip"] for c in chosen],
            "p": round(joint, 4),
            "fair": round(1.0 / joint, 2),
            "naive_fair": round(1.0 / naive, 2),
            "diff_pct": int(round(diff * 100)),
        })
    out.sort(key=lambda e: abs(e["diff_pct"]), reverse=True)
    return out[:count]


def corner_legs(probs, home, away):
    """Use only the complete, margin-free groups shared with the market table."""
    keys = [("corners", direction, line) for line in (8.5, 9.5, 10.5, 11.5)
            for direction in ("over", "under")]
    keys.extend(("corner_result", side, None) for side in ("home", "away"))
    legs = []
    for key in keys:
        p = probs.get(key)
        if p is None or not 0 < p < 1:
            continue
        label = extra_markets.label(*key, home, away)
        legs.append({"id": "c%d" % len(legs), "group": "Corners", "label": label,
                     "slip": label, "spec": {"k": "corner"}, "p": round(float(p), 8)})
    return legs


def web_payload(grid, home, away, probs=None):
    """Grid and legs, small enough to sit in the page.

    The grid arrives already corrected, so nothing here has to know about the
    correction and every leg price is automatically the same number the rest
    of the page prints for that bet.

    Cells are sent as integers in parts per million. At that resolution the
    worst rounding error across the whole grid is far below the fourth decimal
    a price is quoted to, and it roughly halves the bytes against decimals.
    """
    g = np.asarray(grid, dtype=float)
    flat = (g * WEB_SCALE).round().astype(int)
    legs = web_legs(home, away)
    for leg in legs:
        leg.pop("row", None)
        leg["p"] = round(_region(g, leg["spec"]), 8)
    return {
        "scale": WEB_SCALE,
        "size": int(flat.shape[0]),
        "grid": [int(v) for v in flat.reshape(-1)],
        "legs": legs + corner_legs(probs or {}, home, away),
        "examples": web_examples(g, legs),
    }
