"""The match profile block.

Every line here is derived from a stat in the feed. Lines we cannot support are
not printed, which is why some of the original design is missing:

  Bookings       removed. The backtest showed that knowing which teams are
                 playing makes card predictions about 3% WORSE than using the
                 league average, in two separate leagues. The referee drives
                 cards and is not published pre-match, so there is nothing
                 honest to say.
  Penalties      removed. No penalty rates at team level in the feed.
  Risk of injury removed. No injury data at all.
  Key area       removed. No positional data.
"""


def _f(team, key):
    v = (team.get("stats") or team).get(key)
    return float(v) if isinstance(v, (int, float)) else None


def _name(team):
    return team.get("cleanName") or team.get("name") or "?"


def _band(value, low, high, labels):
    if value is None:
        return None
    if value < low:
        return labels[0]
    if value > high:
        return labels[2]
    return labels[1]


def build(home, away, league, lam_home=None, lam_away=None, corners=None):
    """home/away: league-teams entries. league: league-season averages."""
    lg_goals = float(league.get("seasonAVG_overall") or 2.7)
    lg_corners = float(league.get("cornersAVG_overall") or 9.8)

    exp_goals = (lam_home + lam_away) if (lam_home and lam_away) else None
    rows = []

    if exp_goals is not None:
        rows.append({
            "label": "Game flow",
            "value": _band(exp_goals, lg_goals - 0.5, lg_goals + 0.5,
                           ["Cagey", "Balanced", "Open"]),
            "detail": "%.2f goals expected, league average %.2f" % (exp_goals, lg_goals),
        })

    if corners is not None:
        rows.append({
            "label": "Corner count",
            "value": _band(corners, lg_corners - 1.0, lg_corners + 1.0,
                           ["Low", "Average", "High"]),
            "detail": "%.1f expected, league average %.1f" % (corners, lg_corners),
        })

    fh = _f(home, "firstGoalScoredPercentage_home")
    fa = _f(away, "firstGoalScoredPercentage_away")
    if fh is not None and fa is not None:
        # Deliberately no verdict. The two percentages come from different
        # sets of matches, so calling a winner would imply a comparison the
        # numbers do not support.
        rows.append({
            "label": "Scores first",
            "value": "%.0f%% v %.0f%%" % (fh, fa),
            "detail": "%s at home, %s away" % (_name(home), _name(away)),
        })

    csh = _f(home, "seasonCSPercentage_home")
    csa = _f(away, "seasonCSPercentage_away")
    if csh is not None and csa is not None:
        rows.append({
            "label": "Clean sheets",
            "value": "%.0f%% v %.0f%%" % (csh, csa),
            "detail": "%s at home, %s away" % (_name(home), _name(away)),
        })

    ph = _f(home, "seasonPPG_home")
    pa = _f(away, "seasonPPG_away")
    if ph is not None and pa is not None:
        rows.append({
            "label": "Home and away form",
            "value": "%.2f v %.2f points a game" % (ph, pa),
            "detail": "%s at home, %s on the road" % (_name(home), _name(away)),
        })

    return [r for r in rows if r.get("value") is not None]
