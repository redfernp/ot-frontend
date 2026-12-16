"""Pre-match estimates conditional on starting. These are table rows, not tips."""
from collections import defaultdict
import math
import urllib.error

import numpy as np

import footystats
import insight


def squads(season_id):
    clubs = defaultdict(dict)
    page = 1
    while True:
        try:
            response = footystats.get("league-players", season_id=season_id,
                                      include="stats", page=page)
        except (urllib.error.URLError, SystemExit):
            return {}
        pager = response.get("pager") or {}
        if int(pager.get("current_page", page)) != page or not response.get("data"):
            return {}
        for player in response["data"]:
            if player.get("club_team_id") and player.get("id"):
                clubs[player["club_team_id"]][player["id"]] = player
        if page >= int(pager.get("max_page", 1)):
            return clubs
        page += 1


MIN_MINUTES = 270
MIN_STARTER_MINUTES = 75
PRIOR_MINUTES = 900


def eligible(player):
    apps = player.get("appearances_overall") or 0
    minutes = player.get("minutes_played_overall") or 0
    return (apps > 0 and minutes >= MIN_MINUTES
            and bool(player.get("position")))


def position_rates(squads_by_id):
    """Pool events per minute in the same competition and role, including zeros."""
    totals = defaultdict(lambda: [0, 0])
    for squad in squads_by_id.values():
        for player in squad.values():
            if not eligible(player):
                continue
            for event in ("goals_overall", "cards_overall"):
                count = player.get(event)
                if count is not None and count >= 0:
                    pair = totals[player["position"], event]
                    pair[0] += count
                    pair[1] += player["minutes_played_overall"]
    return {key: events / minutes for key, (events, minutes) in totals.items()}


def rate(player, event, priors):
    prior = priors.get((player["position"], event))
    count = player.get(event)
    if prior is None or count is None or count < 0:
        return 0.
    return (count + PRIOR_MINUTES * prior) / (player["minutes_played_overall"] + PRIOR_MINUTES)


def display_name(player):
    name = player.get("known_as") or player.get("full_name")
    # Both feed fields repeat the first name for this player. Keep genuine
    # repeated names elsewhere and let any upstream correction take precedence.
    if player["id"] == 986483 and name == "Jules Ahoka Jules":
        return "Jules Ahoka"
    return name


def build(grid, squads_by_id, done, fx):
    priors = position_rates(squads_by_id)
    rows = []
    x, y = np.indices(grid.shape)
    total = x + y
    for side, goals in (("home", x), ("away", y)):
        team = fx[side + "ID"]
        matches = sum(team in (m["homeID"], m["awayID"]) for m in done)
        if not matches:
            continue
        squad = squads_by_id.get(team, {})
        team_goals = sum(max(0, p.get("goals_overall") or 0) for p in squad.values())
        for player in squad.values():
            apps = player.get("appearances_overall") or 0
            minutes = player.get("minutes_played_overall") or 0
            name = display_name(player)
            if not name or not eligible(player):
                continue
            duration = min(90., max(MIN_STARTER_MINUTES, minutes / apps))
            fraction = duration / 90
            scored = player.get("goals_overall") or 0
            cards = player.get("cards_overall") or 0
            estimates = []
            goal_rate = rate(player, "goals_overall", priors)
            card_rate = rate(player, "cards_overall", priors)
            if goal_rate > 0 and team_goals > 0:
                # A starter competes with the rest of the team's usual scoring
                # rate while on the pitch. Goal times are uniform given the score.
                share = 90 * goal_rate / (90 * goal_rate + (team_goals - scored) / matches)
                anytime = 1 - (1 - share*fraction)**goals
                first = share * goals / np.maximum(total, 1) * (1 - (1-fraction)**total)
                estimates.extend([
                    ("anytime_scorer", "Anytime goalscorer", float((grid * anytime).sum())),
                    ("first_scorer", "First goalscorer", float((grid * first).sum())),
                ])
            if card_rate > 0:
                estimates.append(("player_card", "Player to be carded",
                                  -math.expm1(-card_rate * duration)))
            for market, label, p in estimates:
                if p > 0:
                    rows.append(dict(insight.price_row(label, name, p), market=market,
                                     player_id=player["id"], side=side, minutes=minutes,
                                     position=player["position"],
                                     start_rate=round(min(1., apps / matches), 4),
                                     expected_minutes=round(duration, 1),
                                     appearances=apps, events=cards if market == "player_card" else scored))
    rows.sort(key=lambda r: (r["market"], -r["prob"], r["player_id"]))
    return {"condition": "Our prices assume the player starts. Check the team news before kick-off.",
            "rows": rows} if rows else None
