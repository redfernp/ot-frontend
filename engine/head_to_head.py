"""Keep the all-meetings record and the latest five scores in playing order."""


def record(match, *, club):
    data = match.get("h2h")
    if not isinstance(data, dict):
        return None
    teams = {str(match["homeID"]): match["home_name"], str(match["awayID"]): match["away_name"]}
    games = []
    home = draws = 0
    seen = set()
    raw = data.get("previous_matches_ids") or []
    for row in raw:
        a, b = str(row.get("team_a_id")), str(row.get("team_b_id"))
        ts = row.get("date_unix")
        x, y = row.get("team_a_goals"), row.get("team_b_goals")
        if ({a, b} != teams.keys() or not isinstance(ts, int) or not 0 < ts < match["date_unix"]
                or not all(isinstance(n, int) and n >= 0 for n in (x, y))
                or row.get("id", ts) in seen):
            continue
        seen.add(row.get("id", ts))
        if x == y:
            draws += 1
        elif (a if x > y else b) == str(match["homeID"]):
            home += 1
        games.append(dict(date=ts, home=teams[a], away=teams[b], home_goals=x, away_goals=y))
    games.sort(key=lambda g: g["date"], reverse=True)
    result = data.get("previous_matches_results") or {}
    total = result.get("totalMatches")
    counts = [result.get(k) for k in ("team_a_wins", "team_b_wins", "draw")]
    # A truncated list can still have a complete summary. Discard aggregates
    # when the source includes a future game or an unrelated team.
    complete = (len(games) == len(raw) and isinstance(total, int) and total >= len(games)
                and all(isinstance(n, int) and n >= 0 for n in counts) and sum(counts) == total)
    if complete:
        home, away, draws = counts
    else:
        if not games and total != 0 and data.get("previous_matches_ids") != []:
            return None
        total = len(games)
        away = total - draws - home
    out = dict(total=total, home_wins=home, away_wins=away, draws=draws, meetings=games[:5])
    if club and complete and total:
        stats = data.get("betting_stats") or {}
        for key in ("over25", "btts"):
            n = stats.get(key)
            if isinstance(n, int) and 0 <= n <= total:
                out[key] = n
    return out
