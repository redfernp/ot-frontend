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


def build(grid, squads_by_id, done, fx):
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
            name = player.get("known_as") or player.get("full_name")
            if apps <= 0 or minutes <= 0 or not name:
                continue
            duration = min(90., minutes / apps)
            fraction = duration / 90
            scored = player.get("goals_overall") or 0
            cards = player.get("cards_overall") or 0
            estimates = []
            if scored > 0:
                # A starter competes with the rest of the team's usual scoring
                # rate while on the pitch. Goal times are uniform given the score.
                rate = 90 * scored / minutes
                share = rate / (rate + (team_goals - scored) / matches)
                anytime = 1 - (1 - share*fraction)**goals
                first = share * goals / np.maximum(total, 1) * (1 - (1-fraction)**total)
                estimates.extend([
                    ("anytime_scorer", "Anytime goalscorer", float((grid * anytime).sum())),
                    ("first_scorer", "First goalscorer", float((grid * first).sum())),
                ])
            if cards > 0:
                estimates.append(("player_card", "Player to be carded",
                                  -math.expm1(-cards * duration / minutes)))
            for market, label, p in estimates:
                if p > 0:
                    rows.append(dict(insight.price_row(label, name, p), market=market,
                                     player_id=player["id"], side=side,
                                     start_rate=round(min(1., apps / matches), 4),
                                     expected_minutes=round(duration, 1),
                                     appearances=apps, events=cards if market == "player_card" else scored))
    rows.sort(key=lambda r: (r["market"], -r["prob"], r["player_id"]))
    return {"condition": "Our prices assume the player starts. Check the team news before kick-off.",
            "rows": rows} if rows else None
