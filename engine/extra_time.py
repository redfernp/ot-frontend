"""The 90-minute view of a match that went to extra time.

Bookmaker prices, and so our tips, cover 90 minutes plus stoppage time. The
FootyStats goal counts include extra-time goals, so a cup tie that finished 2-1
after extra time can be a 1-0 for betting. Checked on 273 extra-time matches
from the 2025/26 and 2026/27 cups:

  * homeGoalCount, awayGoalCount and totalGoalCount cover 120 minutes.
    Shootout goals are not in them.
  * ht_goals_* and goals_2hg_* are wrong when a goal has a time like "105+1":
    the feed counts it in the first half.
  * Corner and card totals include extra time, with no 90-minute figure.
  * homeGoals / awayGoals list every goal's minute. "90+3" is stoppage time and
    counts, "91" and "105+1" do not. A goal with no known time is "-1".
  * team_a_goals_90min / team_b_goals_90min, when filled in, agreed with the
    minute lists every time. Used here only as a cross-check.

Nothing here touches the network or the filesystem.
"""
import json

SIDES = (("home", "a"), ("away", "b"))

# Whole-match figures that include extra time and cannot be split.
WHOLE_MATCH = (
    "team_a_corners", "team_b_corners", "totalCornerCount",
    "team_a_yellow_cards", "team_a_red_cards", "team_b_yellow_cards", "team_b_red_cards",
    "card_timings_recorded",
)


def base_minute(t):
    """'90+3' -> 90, '105+1' -> 105. None when the feed gives no usable time."""
    try:
        minute = int(str(t).split("+")[0].strip(" '"))
    except ValueError:
        return None
    return minute if minute >= 0 else None


def goal_times(match, side):
    """The feed's list of goal times. The todays-matches endpoint sends it as
    JSON text ('["107","50"]'), the others as a list. None when unreadable."""
    times = match.get(side + "Goals")
    if isinstance(times, str):
        try:
            times = json.loads(times or "[]")
        except ValueError:
            return None
    return times if isinstance(times, list) else None


def went_to_extra_time(match):
    """The feed's flag, or any goal timed after the 90th minute."""
    if str(match.get("extra_time")) == "1":
        return True
    return any((base_minute(t) or 0) > 90
               for side, _ in SIDES for t in goal_times(match, side) or [])


def _minutes(match, side):
    """Base minute of every goal for one side, or None unless all are known."""
    times = goal_times(match, side)
    count = match.get(side + "GoalCount")
    if count == 0 and not times:
        return []
    if times is None or len(times) != count:
        return None
    minutes = [base_minute(t) for t in times]
    return None if None in minutes else minutes


def score_at_90(match):
    """(home, away) after 90 minutes, or None when it cannot be known for sure."""
    if not went_to_extra_time(match):
        return match.get("homeGoalCount"), match.get("awayGoalCount")
    score = []
    for side, team in SIDES:
        minutes = _minutes(match, side)
        if minutes is None:
            return None
        goals = sum(m <= 90 for m in minutes)
        feed = match.get("team_%s_goals_90min" % team)
        if isinstance(feed, int) and feed >= 0 and feed != goals:
            return None
        score.append(goals)
    return tuple(score)


def at_90(match):
    """The match as it stood after 90 minutes, in the feed's own field names, so
    every settlement rule can read it unchanged. None when goal times are
    missing. A match without extra time comes back as it is.
    """
    if not went_to_extra_time(match):
        return match
    score = score_at_90(match)
    if score is None:
        return None
    out = {k: v for k, v in match.items() if k not in WHOLE_MATCH}
    out["extra_time"] = 0
    out["totalGoalCount"] = sum(score)
    for (side, team), goals in zip(SIDES, score):
        first_half = sum(m <= 45 for m in _minutes(match, side))
        out[side + "GoalCount"] = goals
        out["ht_goals_team_" + team] = first_half
        out["goals_2hg_team_" + team] = goals - first_half
        out[side + "Goals"] = [t for t in goal_times(match, side) or [] if base_minute(t) <= 90]
        out.pop(side + "Goals_timings", None)
        # Goalscorers: keep the list only if it covers every goal, since a
        # missing scorer would settle that player's tip as lost.
        key = "team_%s_goal_details" % team
        details = match.get(key) or []
        minutes = [base_minute(g.get("time")) for g in details]
        if len(details) == match[side + "GoalCount"] and None not in minutes:
            out[key] = [g for g, m in zip(details, minutes) if m <= 90]
        else:
            out["scorers_incomplete"] = True
    return out
