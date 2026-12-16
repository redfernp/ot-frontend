"""Additional feed selections. Half and corner outcomes need their own quotes."""
import markets
from market_anchor import consensus

RESULTS = ("home", "draw", "away")
DIRECTIONS = ("over", "under")
GROUPS = {
    "ht_result": "Half Time Result", "sh_result": "Second Half Result",
    "ht_goals": "1st Half Goals", "sh_goals": "2nd Half Goals",
    "corner_result": "Corners 1X2", "corners": "Corners",
    "first_team": "Team to score first",
}
FIELDS = {}
for market, prefix in (("ht_result", "1st_half_result"), ("sh_result", "2nd_half_result"),
                       ("corner_result", "corners"), ("first_team", "team_to_score_first")):
    for side, suffix in zip(RESULTS, ("1", "x", "2")):
        FIELDS[market, "none" if market == "first_team" and side == "draw" else side, None] = (
            f"odds_{prefix}_{suffix}")
for market, prefix, lines in (
        ("goals", "ft", (.5, 4.5)), ("ht_goals", "1st_half", (.5, 1.5, 2.5, 3.5)),
        ("sh_goals", "2nd_half", (.5, 1.5, 2.5, 3.5)),
        ("corners", "corners", (7.5, 8.5, 9.5, 10.5, 11.5))):
    for line in lines:
        for side in DIRECTIONS:
            tag = "_" if market == "corners" else ""
            FIELDS[market, side, line] = f"odds_{prefix}_{side}{tag}{int(line*10):02d}"
for code in ("1X", "12", "X2"):
    FIELDS["double_chance", code, None] = "odds_doublechance_" + code.lower()
for side, code in (("home", "1"), ("away", "2")):
    FIELDS["win_to_nil", side, None] = "odds_win_to_nil_" + code


def comparison(market, side, line):
    if market not in GROUPS or market == "first_team":
        return None
    if line is None:
        return GROUPS[market], ("Home", "Draw", "Away"), side.title()
    return GROUPS[market], (f"Over {line}", f"Under {line}"), f"{side.title()} {line}"


def quoted(fixture, odds):
    """Use complete book groups, falling back to complete scalar feed groups."""
    out = {}
    odds = odds if isinstance(odds, dict) else {}
    for market, side, line in FIELDS:
        if side not in ("over", "home"):
            continue
        spec = comparison(market, side, line)
        if not spec:
            continue
        name, labels, _ = spec
        keys = [(market, s, line) for s in (RESULTS if line is None else DIRECTIONS)]
        p, n = consensus(odds.get(name), labels)
        if not n:
            group = {label: {"feed": fixture.get(FIELDS[k])} for label, k in zip(labels, keys)}
            p, n = consensus(group, labels)
        if n:
            out.update(zip(keys, map(float, p)))
    return out


def label(market, side, line, home, away):
    team = home if side == "home" else away
    if market == "double_chance":
        return {"1X": f"{home} or draw", "X2": f"{away} or draw", "12": "Either team to win"}[side]
    if market == "win_to_nil":
        return f"{team} to win to nil"
    if market == "first_team":
        return "No goals" if side == "none" else f"{team} to score first"
    if market == "corners":
        return f"{side.title()} {line} corners"
    if market == "corner_result":
        return "Equal corners" if side == "draw" else f"{team} to win more corners"
    half = "first half" if market.startswith("ht_") else "second half"
    if line is not None:
        return f"{side.title()} {line} goals in the {half}"
    return f"Draw in the {half}" if side == "draw" else f"{team} to win the {half}"


def rows(probs, home, away):
    for key in FIELDS:
        market, side, line = key
        if key in probs and market in GROUPS:
            yield GROUPS[market], label(market, side, line, home, away), probs[key]


def venue_stat(key, fixture, done):
    """Count this exact selection in each team's prior games at this venue type."""
    market, side, line = key
    if market not in GROUPS:
        return None
    facts = []
    for venue, where in (("home", "at home"), ("away", "away")):
        results = []
        for match in done:
            if (match[venue + "ID"] != fixture[venue + "ID"]
                    or match["date_unix"] >= fixture["date_unix"]):
                continue
            try:
                results.append(markets.settle_one(market, match, side, line))
            except markets.Unsettleable:
                continue
        if results and results.count(markets.WON) > len(results) / 2:
            name = fixture[venue + "_name"]
            facts.append(f"{results.count(markets.WON)} of {len(results)} games for {name} {where}")
    if not facts:
        return None
    subject = {"home": "The home team", "away": "The away team"}.get(side)
    if market == "corner_result":
        event = f"{subject} won more corners" if subject else "The teams finished level on corners"
    elif market == "first_team":
        event = f"{subject} scored first" if subject else "Neither team scored"
    elif market.endswith("_result"):
        half = "first half" if market == "ht_result" else "second half"
        event = f"{subject} won the {half}" if subject else f"The {half} ended level"
    else:
        event = "There were " + label(market, side, line, "", "").lower()
    return event + " in " + " and ".join(facts) + "."
