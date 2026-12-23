"""Settlement rules for OddsTips.

One pure function per market. Each takes the FootyStats `match` payload for a
completed fixture plus the tip's selection, and returns one of the outcomes
below. Nothing here touches the network or the filesystem, so every rule is
directly testable against a stored match payload.

Field names were read off a real completed fixture, not assumed. The ones used:
  homeGoalCount, awayGoalCount, totalGoalCount
  ht_goals_team_a, ht_goals_team_b, HTGoalCount
  team_a_corners, team_b_corners, totalCornerCount
  team_a_yellow_cards, team_a_red_cards (and team_b_*)
  team_a_goal_details, team_b_goal_details  (player_id, time, type)
  status, extra_time

Everything settles on 90 minutes plus stoppage time. settle_one hands the rules
the 90-minute view of an extra-time match (extra_time.py), so no rule here has
to know about extra time.
"""
import extra_time

WON = "won"
LOST = "lost"
VOID = "void"
PUSH = "push"


class Unsettleable(Exception):
    """The feed does not carry what this market needs."""


def _need(match, *keys):
    out = []
    for k in keys:
        v = match.get(k)
        if v is None:
            raise Unsettleable("missing field: %s" % k)
        out.append(v)
    return out


def _ou(total, line, over):
    """Over/under against a line. A whole-number line pushes on the exact total."""
    if total == line:
        return PUSH
    hit = total > line
    return WON if hit == over else LOST


# Card convention: yellow + red as the feed reports them. A player sent off for
# a second yellow may be counted as both a yellow and a red, which is also how
# most books price "total cards". Whatever we publish, the page must state it.
def _cards(match):
    v = [match.get(k) for k in (
        "team_a_yellow_cards", "team_a_red_cards",
        "team_b_yellow_cards", "team_b_red_cards")]
    if any(x is None for x in v):
        raise Unsettleable("cards not recorded")
    return sum(v)


def _scorers(match, side=None):
    """Player ids who scored, own goals excluded."""
    if match.get("scorers_incomplete"):
        raise Unsettleable("incomplete goalscorer detail")
    out = []
    sides = ("team_a_goal_details", "team_b_goal_details")
    if side == "home":
        sides = ("team_a_goal_details",)
    elif side == "away":
        sides = ("team_b_goal_details",)
    for k in sides:
        for g in match.get(k) or []:
            if str(g.get("type", "")).lower().startswith("own"):
                continue
            if g.get("player_id"):
                out.append((int(g["player_id"]), _minute(g.get("time"))))
    return out


def _minute(t):
    """'45+2' -> 45.2 so stoppage-time goals sort after the 45th minute."""
    if t is None:
        return 10 ** 6
    s = str(t)
    if "+" in s:
        a, b = s.split("+", 1)
        try:
            return int(a) + int(b) / 100.0
        except ValueError:
            return 10 ** 6
    try:
        return float(s)
    except ValueError:
        return 10 ** 6


def m_1x2(match, sel, line=None):
    h, a = _need(match, "homeGoalCount", "awayGoalCount")
    res = "home" if h > a else ("away" if a > h else "draw")
    return WON if sel == res else LOST


def m_double_chance(match, sel, line=None):
    h, a = _need(match, "homeGoalCount", "awayGoalCount")
    res = "home" if h > a else ("away" if a > h else "draw")
    allowed = {"1X": {"home", "draw"}, "12": {"home", "away"}, "X2": {"draw", "away"}}
    if sel not in allowed:
        raise Unsettleable("unknown double chance: %s" % sel)
    return WON if res in allowed[sel] else LOST


def m_btts(match, sel, line=None):
    h, a = _need(match, "homeGoalCount", "awayGoalCount")
    both = h > 0 and a > 0
    want = sel in ("yes", True, "y")
    return WON if both == want else LOST


def m_goals(match, sel, line):
    (t,) = _need(match, "totalGoalCount")
    return _ou(t, line, sel == "over")


def _pair(match, keys):
    a, b = _need(match, *keys)
    if min(a, b) < 0:
        raise Unsettleable("counts not recorded")
    return a, b


HT = ("ht_goals_team_a", "ht_goals_team_b")
SH = ("goals_2hg_team_a", "goals_2hg_team_b")
CORNERS = ("team_a_corners", "team_b_corners")


def _result_rule(keys):
    def settle(match, sel, line=None):
        a, b = _pair(match, keys)
        return WON if sel == ("home" if a > b else "away" if b > a else "draw") else LOST
    return settle


def m_ht_goals(match, sel, line):
    return _ou(sum(_pair(match, HT)), line, sel == "over")


def m_sh_goals(match, sel, line):
    return _ou(sum(_pair(match, SH)), line, sel == "over")


def m_corners(match, sel, line):
    return _ou(sum(_pair(match, CORNERS)), line, sel == "over")


def m_first_team(match, sel, line=None):
    h, a = _pair(match, ("homeGoalCount", "awayGoalCount"))
    if h == 0 or a == 0:
        first = "home" if h else "away" if a else "none"
    else:
        # Use the awarded team, including own goals. Never guess a tie.
        def earliest(side, count):
            times = match.get(side + "Goals_timings") or match.get(side + "Goals")
            if not isinstance(times, list) or len(times) != count:
                raise Unsettleable("missing goal times")
            minutes = [_minute(t) for t in times]
            if any(not 0 <= t < 1000 for t in minutes):
                raise Unsettleable("invalid goal time")
            return min(minutes)
        x, y = earliest("home", h), earliest("away", a)
        if x == y:
            raise Unsettleable("ambiguous first goal")
        first = "home" if x < y else "away"
    return WON if sel == first else LOST


def m_cards(match, sel, line):
    return _ou(_cards(match), line, sel == "over")


def m_correct_score(match, sel, line=None):
    h, a = _need(match, "homeGoalCount", "awayGoalCount")
    return WON if sel.strip() == "%s-%s" % (h, a) else LOST


def m_anytime_scorer(match, sel, line=None):
    ids = [p for p, _ in _scorers(match)]
    if not match.get("goal_timings_recorded") and not ids:
        raise Unsettleable("no goalscorer detail")
    return WON if int(sel) in ids else LOST


def m_first_scorer(match, sel, line=None):
    got = _scorers(match)
    if not got:
        # 0-0 is a loss on first scorer, not a void.
        (t,) = _need(match, "totalGoalCount")
        if t == 0:
            return LOST
        raise Unsettleable("goals scored but no scorer detail")
    first = min(got, key=lambda x: x[1])[0]
    return WON if int(sel) == first else LOST


def m_player_card(match, sel, line=None):
    if not match.get("card_timings_recorded"):
        raise Unsettleable("no card detail")
    for team in ("team_a", "team_b"):
        events = match.get(team + "_card_details")
        if not isinstance(events, list) or len(events) < (match.get(team + "_cards_num") or 0):
            raise Unsettleable("incomplete card detail")
        if any(str(event.get("player_id")) == str(sel) for event in events):
            return WON
    return LOST


def m_win_to_nil(match, sel, line=None):
    h, a = _need(match, "homeGoalCount", "awayGoalCount")
    win, conceded = (h > a, a) if sel == "home" else (a > h, h)
    return WON if (win and conceded == 0) else LOST


def m_dnb(match, sel, line=None):
    """Draw no bet. The stake comes back on a draw, so a draw is a void."""
    h, a = _need(match, "homeGoalCount", "awayGoalCount")
    if h == a:
        return VOID
    return WON if ((h > a) == (sel == "home")) else LOST


def m_odd_even(match, sel, line=None):
    # 0-0 is an even total, which is how bookmakers settle it.
    total = sum(_need(match, "homeGoalCount", "awayGoalCount"))
    return WON if ((total % 2 == 1) == (sel == "odd")) else LOST


def m_winning_margin(match, sel, line):
    h, a = _pair(match, ("homeGoalCount", "awayGoalCount"))
    if sel not in ("home", "away") or line not in (2, 3):
        raise Unsettleable("unknown winning margin")
    margin = h - a if sel == "home" else a - h
    return WON if margin >= line else LOST


def m_goal_range(match, sel, line=None):
    total = sum(_pair(match, ("homeGoalCount", "awayGoalCount")))
    if sel not in ("0-1", "2-3", "4+"):
        raise Unsettleable("unknown goal range")
    band = "0-1" if total <= 1 else "2-3" if total <= 3 else "4+"
    return WON if sel == band else LOST


def m_team_total(match, sel, line):
    """One team's goals against a line. sel is home_over, away_under, etc."""
    side, direction = sel.split("_")
    h, a = _pair(match, ("homeGoalCount", "awayGoalCount"))
    return _ou(h if side == "home" else a, line, direction == "over")


def m_team_score(match, sel, line):
    """Team to score `line` or more. No push: 2+ either happens or it does not."""
    h, a = _need(match, "homeGoalCount", "awayGoalCount")
    return WON if (h if sel == "home" else a) >= line else LOST


def m_bet_builder(match, sel, line=None):
    """Every leg must win. `sel` is the list of legs stored on the tip.

    A bookmaker voids a losing-leg-free builder that contains a void leg and
    reprices the rest. We cannot reprice without the bookmaker's own odds, so a
    void leg voids the whole bet. That is the conservative call: it never
    credits us with a win we did not clearly have.
    """
    if not sel:
        raise Unsettleable("bet builder has no legs")
    outcomes = [settle_one(leg["market"], match, leg["selection"], leg.get("line"))
                for leg in sel]
    if any(o == LOST for o in outcomes):
        return LOST
    if any(o in (VOID, PUSH) for o in outcomes):
        return VOID
    return WON


RULES = {
    "bet_builder": m_bet_builder,
    "win_to_nil": m_win_to_nil,
    "dnb": m_dnb,
    "odd_even": m_odd_even,
    "winning_margin": m_winning_margin,
    "goal_range": m_goal_range,
    "team_total": m_team_total,
    "team_score": m_team_score,
    "1x2": m_1x2,
    "double_chance": m_double_chance,
    "btts": m_btts,
    "goals": m_goals,
    "ht_goals": m_ht_goals,
    "sh_goals": m_sh_goals,
    "ht_result": _result_rule(HT),
    "sh_result": _result_rule(SH),
    "corner_result": _result_rule(CORNERS),
    "first_team": m_first_team,
    "corners": m_corners,
    "cards": m_cards,
    "correct_score": m_correct_score,
    "anytime_scorer": m_anytime_scorer,
    "first_scorer": m_first_scorer,
    "player_card": m_player_card,
}


def settle_one(market, match, selection, line=None):
    """Outcome for a single tip. Raises Unsettleable if the feed falls short."""
    if str(match.get("status")) != "complete":
        raise Unsettleable("match status is %r, not complete" % match.get("status"))
    fn = RULES.get(market)
    if fn is None:
        raise Unsettleable("unknown market: %s" % market)
    match = extra_time.at_90(match)
    if match is None:
        raise Unsettleable("extra time played and the 90-minute score is not certain")
    return fn(match, selection, line)


def profit(outcome, price, stake=1.0):
    """Profit in stake units. Level stakes, decimal price."""
    if outcome == WON:
        return round(stake * (float(price) - 1.0), 4)
    if outcome == LOST:
        return round(-stake, 4)
    return 0.0
