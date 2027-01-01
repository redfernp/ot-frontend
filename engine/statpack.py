"""Stat packs for the fixtures people actually search for.

A tip on its own asks the reader to take our word for it. A stat pack lets them
check the reasoning, disagree with it, and still find the page worth the visit.
That is the whole product argument: we cannot promise profit, so we compete on
being the best free read on the match.

Three rules the numbers follow here.

Venue-correct. A home side's home record is compared against an away side's
away record, never the blended season figure. Arsenal average 2.02 expected
goals at home and 1.30 away. Quoting 1.61 for both flatters one fixture and
libels the other, and almost every tipster site quotes the blend.

Counts, not just rates. "Kept 5 clean sheets in 9 at home" is checkable in a way
that "56%" is not, and it carries its own sample size, so a reader can see when
a number rests on four matches.

Domestic stats for European ties. A club six games into a Champions League
league phase has no meaningful sample in that competition. Where we hold their
domestic league we use that instead, and say which one the numbers come from.
"""
import datetime
import json
import os

import footystats

HERE = os.path.dirname(os.path.abspath(__file__))
LEAGUES = os.path.join(HERE, "data", "leagues.json")
CACHE_DIR = os.path.join(HERE, "data", "teamstats")
CACHE_HOURS = 20

# Which fixtures get a pack. "all" means every match in the competition; the
# European knockouts get one only when an English club is involved, because
# that is who the audience follows and the pack costs an API call either way.
BIG_GAME = {
    "England Premier League": "all",
    "England National League": "all",
    "Europe UEFA Champions League": "all",
    "Europe UEFA Europa League": "english",
    "Europe UEFA Europa Conference League": "english",
}

# Below this many matches at a venue the splits are noise, so the pack prints
# the count and the page can caveat it rather than pretending to precision.
THIN_SAMPLE = 5


def _leagues():
    with open(LEAGUES, encoding="utf-8") as fh:
        return [lg for lg in json.load(fh)["leagues"] if not lg.get("deferred")]


def _domestic_season_ids():
    """Domestic leagues only. Cups and continental competitions carry small,
    lopsided samples, so they never serve as a stat source for another match."""
    out = []
    for lg in _leagues():
        name = lg["name"]
        if name.startswith(("Europe ", "International ")):
            continue
        if any(w in name for w in ("Cup", "Trophy", "Play-offs", "Copa del Rey", "Coppa Italia", "Pokal")):
            continue
        out.append((lg["current_season_id"], name))
    return out


def _english_season_ids():
    return [lg["current_season_id"] for lg in _leagues()
            if lg["name"].startswith("England ")
            and "Cup" not in lg["name"]]


def _cached_teams(season_id):
    """league-teams for one season, cached on disk for the day.

    The index is rebuilt for every fixture otherwise, and the hourly request cap
    is the real constraint on this pipeline, not time.
    """
    os.makedirs(CACHE_DIR, exist_ok=True)
    path = os.path.join(CACHE_DIR, "%s.json" % season_id)
    if os.path.exists(path):
        age = datetime.datetime.now().timestamp() - os.path.getmtime(path)
        if age < CACHE_HOURS * 3600:
            with open(path, encoding="utf-8") as fh:
                return json.load(fh)
    try:
        data = footystats.get("league-teams", season_id=season_id, include="stats")["data"]
    except SystemExit:
        return []
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False)
    os.replace(tmp, path)
    return data


_INDEX = None
_ENGLISH = None


def team_index():
    """{team_id: (team, league_name)} across every domestic league we hold.

    Used to give a European fixture the clubs' league numbers instead of six
    games of continental sample.
    """
    global _INDEX
    if _INDEX is None:
        _INDEX = {}
        for sid, name in _domestic_season_ids():
            for t in _cached_teams(sid):
                _INDEX.setdefault(t["id"], (t, name))
    return _INDEX


def english_team_ids():
    global _ENGLISH
    if _ENGLISH is None:
        _ENGLISH = set()
        for sid in _english_season_ids():
            _ENGLISH.update(t["id"] for t in _cached_teams(sid))
    return _ENGLISH


def is_big_game(competition, home_id, away_id):
    rule = BIG_GAME.get(competition)
    if rule is None:
        return False
    if rule == "all":
        return True
    eng = english_team_ids()
    return home_id in eng or away_id in eng


# ---------------------------------------------------------------- the pack

def _s(team):
    return (team or {}).get("stats") or team or {}


def _v(team, key):
    v = _s(team).get(key)
    if v in (None, "", -1, "-1"):
        return None
    return v if isinstance(v, (int, float)) else None


# label, field stem (venue suffix added), how to render
SECTIONS = [
    ("Home and away form", [
        ("Matches played", "seasonMatchesPlayed", "int"),
        ("Won / drawn / lost", "wdl", "wdl"),
        ("Points per game", "seasonPPG", "2dp"),
        ("Win rate", "winPercentage", "pct"),
    ]),
    ("Attacking stats", [
        ("Goals scored per game", "seasonScoredAVG", "2dp"),
        ("Expected goals per game", "xg_for_avg", "2dp"),
        ("Shots per game", "shotsAVG", "1dp"),
        ("Shots on target per game", "shotsOnTargetAVG", "1dp"),
        ("Possession", "possessionAVG", "pct"),
        ("Dangerous attacks per game", "dangerous_attacks_avg", "1dp"),
    ]),
    ("Defensive stats", [
        ("Goals conceded per game", "seasonConcededAVG", "2dp"),
        ("Expected goals against", "xg_against_avg", "2dp"),
        ("Clean sheets", "seasonCS", "count"),
        ("Failed to score", "seasonFTS", "count"),
    ]),
    ("Both teams to score and goals markets", [
        ("Both teams scored", "seasonBTTS", "count"),
        ("Over 1.5 goals", "seasonOver15Num", "count"),
        ("Over 2.5 goals", "seasonOver25Num", "count"),
        ("Over 3.5 goals", "seasonOver35Num", "count"),
        ("Scored in both halves", "scoredBothHalvesPercentage", "pct"),
        ("Scored first", "firstGoalScoredPercentage", "pct"),
    ]),
    ("First half stats", [
        ("Points per game at half time", "HTPPG", "2dp"),
        ("Leading at half time", "leadingAtHTPercentage", "pct"),
        ("Half-time clean sheets", "seasonCSHT", "count"),
    ]),
    ("Corners, fouls and cards", [
        ("Corners won per game", "cornersAVG", "1dp"),
        ("Corners conceded per game", "cornersAgainstAVG", "1dp"),
        ("Fouls per game", "foulsAVG", "1dp"),
        ("Cards per game", "cardsAVG", "2dp"),
        ("Offsides per game", "offsidesAVG", "1dp"),
    ]),
]

BUCKETS = [("0-15", "0_to_15"), ("16-30", "16_to_30"), ("31-45", "31_to_45"),
           ("46-60", "46_to_60"), ("61-75", "61_to_75"), ("76-90", "76_to_90")]


def _render(team, stem, kind, venue, played):
    if kind == "wdl":
        w, d, l = (_v(team, "seasonWinsNum_" + venue),
                   _v(team, "seasonDrawsNum_" + venue),
                   _v(team, "seasonLossesNum_" + venue))
        if None in (w, d, l):
            return None, None
        return "%d-%d-%d" % (w, d, l), [w, d, l]
    val = _v(team, stem + "_" + venue)
    if val is None:
        return None, None
    if kind == "int":
        return "%d" % val, val
    if kind == "2dp":
        return "%.2f" % val, round(float(val), 2)
    if kind == "1dp":
        return "%.1f" % val, round(float(val), 1)
    if kind == "pct":
        return "%d%%" % round(val), round(float(val), 1)
    if kind == "count":
        # A count on its own is unreadable without its denominator: "3" could
        # be three in four or three in thirty.
        if not played:
            return "%d" % val, val
        return "%d of %d" % (val, played), val
    return str(val), val


def _timing(team, venue):
    played = _v(team, "seasonMatchesPlayedGoalTimingRecorded_" + venue)
    out = {"buckets": [b[0] for b in BUCKETS], "scored": [], "conceded": [],
           "matches": played}
    for _, key in BUCKETS:
        out["scored"].append(_v(team, "goals_scored_min_%s_%s" % (key, venue)) or 0)
        out["conceded"].append(_v(team, "goals_conceded_min_%s_%s" % (key, venue)) or 0)
    if not any(out["scored"]) and not any(out["conceded"]):
        return None
    return out


def build(home_t, away_t, home_name, away_name, home_source=None, away_source=None):
    """The pack. home_t is read on its home split, away_t on its away split."""
    hp = _v(home_t, "seasonMatchesPlayed_home")
    ap = _v(away_t, "seasonMatchesPlayed_away")

    sections = []
    for title, spec in SECTIONS:
        rows = []
        for label, stem, kind in spec:
            hv, hr = _render(home_t, stem, kind, "home", hp)
            av, ar = _render(away_t, stem, kind, "away", ap)
            if hv is None and av is None:
                continue
            rows.append({"label": label, "home": hv, "away": av,
                         "home_raw": hr, "away_raw": ar})
        if rows:
            sections.append({"title": title, "rows": rows})

    pack = {
        "home": home_name, "away": away_name,
        "home_matches": hp, "away_matches": ap,
        "sections": sections,
        "timing": {"home": _timing(home_t, "home"), "away": _timing(away_t, "away")},
        "note": "%s's home record against %s's away record. No blended "
                "season averages anywhere on this page."
                % (home_name, away_name),
    }
    # Where the numbers came from matters most for European ties, where the
    # club's continental sample is a handful of games and the domestic one is
    # not. The page says so in one line and then moves on.
    if home_source or away_source:
        pack["source"] = {"home": home_source, "away": away_source}
    thin = [n for n, p in ((home_name, hp), (away_name, ap))
            if p is not None and p < THIN_SAMPLE]
    if thin:
        pack["thin_sample"] = thin
    return pack


# ------------------------------------------------- the one-line reason

def intro_stat(pack):
    """Neutral context for fixtures without a supported tip statistic."""
    for section in pack["sections"]:
        for row in section["rows"]:
            if row["label"] == "Shots per game" and row["home"] and row["away"]:
                return (f"{pack['home']} average {row['home']} shots per game at home "
                        f"and {pack['away']} {row['away']} away.")
    return pack["note"]


def _record_lines(name, side, w, d, losses):
    n = w + d + losses
    games = f"{n} {side} games"
    if n in (w, d, losses):
        verb = "won" if w else "drawn" if d else "lost"
        result = "wins" if w else "draws" if d else "defeats"
        return [f"{name} have {verb} all {games}.",
                f"Every {side} game has ended the same way for {name}, with {n} {result} from {n}.",
                f"{n} straight {side} {result} for {name}."]
    if losses == 0:
        return [f"{name} have yet to lose in {games}, drawing {d} of them.",
                f"Nobody has beaten {name} in {games}, though {d} ended level.",
                f"{name} are unbeaten in {games}, with {d} ending level."]
    if w == 0:
        return [f"{name} are still looking for a win after {games}, having lost {losses}.",
                f"{name} have gone {games} without a win, drawing {d}.",
                f"A draw is the best {name} have managed in {games}. They have lost {losses}."]
    if d == max(w, d, losses):
        return [f"{name} keep sharing the points, drawing {d} of {games}.",
                f"Draws are the usual result for {name}, with {d} in {games}.",
                f"Neither side could find a winner in {d} of {name}'s {games}."]
    if w > losses:
        return [f"{name} usually take all three points, winning {w} of {games}.",
                f"{name} have won {w} of {games} and lost just {losses}.",
                f"Opponents have taken points off {name} in only {n-w} of {games}."]
    return [f"{name} have come away empty-handed in {losses} of {games}.",
            f"Points have been hard to come by for {name}, beaten in {losses} of {games}.",
            f"{name} have picked up points in only {n-losses} of {games}."]


def _gap_lines(label, high, low, a, b):
    if label == "Possession":
        return [f"{high} see more of the ball than {low}, averaging {a:g}% possession against {b:g}%.",
                f"{low} spend more time without the ball, averaging {b:g}% possession to {high}'s {a:g}%.",
                f"{high} keep the ball for longer, with {a:g}% possession compared with {b:g}% for {low}."]
    if label == "Goals scored per game":
        return [f"{high} score more often than {low}, averaging {a:g} goals a game to {b:g}.",
                f"{low} find goals harder to come by, scoring {b:g} per game against {high}'s {a:g}.",
                f"{high} are the higher scorers, with {a:g} goals per game compared with {b:g} for {low}."]
    if label == "Goals conceded per game":
        return [f"{low} have been harder to score against, letting in {b:g} a game to {high}'s {a:g}.",
                f"{high} give away more goals, conceding {a:g} per match compared with {low}'s {b:g}.",
                f"{low} have the tighter defence, conceding {b:g} goals a game against {a:g} for {high}."]
    if label == "Shots on target per game":
        return [f"{high} test the keeper more often, with {a:g} shots on target per game to {low}'s {b:g}.",
                f"{low} hit the target less often than {high}, averaging {b:g} shots on goal against {a:g}.",
                f"{high} put more shots on target, averaging {a:g} per match compared with {b:g} for {low}."]
    return [f"{high} win more corners than {low}, averaging {a:g} a game to {b:g}.",
            f"{low} get fewer corners, with {b:g} per match against {high}'s {a:g}.",
            f"{high} lead the corner count by {a-b:.1f} per game compared with {low}."]


def stats_brief(pack, match_id, tip=None):
    """Rank differences by multiples of the minimum gap for that measure."""
    if not pack or min(pack.get("home_matches") or 0, pack.get("away_matches") or 0) < 5:
        return []
    rows = {r["label"]: r for section in pack["sections"] for r in section["rows"]}
    choices = []
    home, away = pack["home"], pack["away"]
    tip = tip or {}
    used = {tip.get("market")} if tip.get("stat_line") else set()
    if "bet_builder" in used:
        used.update(leg["market"] for leg in tip["selection"])

    def add(rank, kind, texts, bar):
        index = (int(match_id) + sum(map(ord, kind))) % len(texts)
        choices.append((rank, kind, {"text": texts[index], "bar": bar}))

    for label, threshold, unit in (
            ("Possession", 10, "%"), ("Goals scored per game", .6, " goals"),
            ("Shots on target per game", 2, " shots on target"),
            ("Corners won per game", 2, " corners"),
            ("Goals conceded per game", .6, " goals conceded")):
        row = rows.get(label, {})
        h, a = row.get("home_raw"), row.get("away_raw")
        if h is None or a is None or min(h, a) < 0 or abs(h-a) + 1e-9 < threshold:
            continue
        if unit == "%" and (min(h, a) == 0 or max(h, a) > 100):
            continue
        if unit == " corners" and used.intersection({"corner_result", "corners"}):
            continue
        if unit == " goals" and "first_team" in used:
            continue
        high, low = (home, away) if h > a else (away, home)
        a1, b1 = max(h, a), min(h, a)
        texts = _gap_lines(label, high, low, a1, b1)
        if label in ("Possession", "Shots on target per game"):
            scoring = rows.get("Goals scored per game", {})
            gh, ga = scoring.get("home_raw"), scoring.get("away_raw")
            if (gh is not None and ga is not None and min(gh, ga) >= 0
                    and (h-a)*(gh-ga) < 0 and abs(gh-ga) + 1e-9 >= .6
                    and "first_team" not in used):
                more, fewer = max(gh, ga), min(gh, ga)
                action = "have more of the ball" if unit == "%" else "hit the target more often"
                texts = [
                    f"{low} score more often ({more:g} goals a game to {fewer:g}) even though {high} {action}.",
                    f"{high} {action}, but {low} score more goals per game ({more:g} to {fewer:g}).",
                    f"{high} {action}, yet it is {low} who score more, averaging {more:g} goals against {fewer:g} per game."]
                label = "contrast"
        add(abs(h-a)/threshold, label, texts, dict(type="split", home=h, away=a,
                                                    unit="%" if unit == "%" else ""))

    for side in ("home", "away"):
        name, n = pack[side], pack[side + "_matches"]
        actual = rows.get("Goals scored per game", {}).get(side + "_raw")
        expected = rows.get("Expected goals per game", {}).get(side + "_raw")
        if (actual is not None and expected is not None and expected > 0 and actual >= 0
                and abs(actual-expected) + 1e-9 >= .4):
            if actual < expected:
                texts = [
                    f"{name} are scoring less than their chances suggest, averaging {actual:.2f} goals from {expected:.2f} expected in {n} {side} games.",
                    f"{name} have fallen short in front of goal over {n} {side} matches, scoring {actual:.2f} per game against {expected:.2f} expected.",
                    f"{name} have created chances worth {expected:.2f} goals per game but averaged just {actual:.2f} goals in {n} {side} games."]
            else:
                texts = [
                    f"{name} are scoring more than their chances suggest, with {actual:.2f} goals per game against {expected:.2f} expected over {n} {side} matches.",
                    f"{name} have made the most of their chances in {n} {side} games, averaging {actual:.2f} goals from {expected:.2f} expected.",
                    f"{name} have beaten their expected tally by {actual-expected:.2f} goals per match across {n} {side} games."]
            add(abs(actual-expected)/.4, "finishing", texts,
                dict(type="target", side=side, actual=actual, expected=expected))
        record = rows.get("Won / drawn / lost", {}).get(side + "_raw")
        if not record or used.intersection({"1x2", "double_chance", "win_to_nil"}):
            continue
        w, d, l = record
        if min(record) < 0 or sum(record) != n or (min(w, l) > 0 and max(record)/n < 2/3):
            continue
        add(max(1, max(record)/n*1.5, 1.25 if min(w, l) == 0 else 0), "record",
            _record_lines(name, side, w, d, l),
            dict(type="record", side=side, wins=w, draws=d, losses=l))

    if any(kind == "contrast" for _, kind, _ in choices):
        choices = [item for item in choices if item[1] != "Goals scored per game"]
    chosen = {}
    for _, kind, item in sorted(choices, key=lambda c: -c[0]):
        if kind in ("Goals scored per game", "finishing") and (
                "finishing" in chosen or "Goals scored per game" in chosen):
            continue
        chosen.setdefault(kind, item)
    return list(chosen.values())[:3] if len(chosen) >= 2 else []


def card_stat(pack, tip):
    """Rank distinct evidence for the pick by how strongly each venue supports it."""
    if not pack or not tip:
        return None
    rows = {r["label"]: r for section in pack["sections"] for r in section["rows"]}
    choices = []
    m, sel, line = tip["market"], tip["selection"], tip.get("line")
    if m == "bet_builder":
        return None
    for side in ("home", "away"):
        n, name = pack[side + "_matches"], pack[side]
        if not n or n < 5:
            continue

        def get(label):
            return rows.get(label, {}).get(side + "_raw")

        def count(hits, event):
            if hits is not None and n/2 < hits <= n:
                owner = "their " if event.startswith(name + " ") else f"{name}'s "
                choices.append((hits/n, n, f"{event} in {hits} of {owner}{n} {side} games."))

        def average(a, b, unit):
            if a is None or b is None or line is None:
                return
            total = round(a + b, 2)
            gap = (total - line) * (1 if sel == "over" else -1)
            if gap > 0:
                choices.append((min(1, .5 + gap / (2 * line)), n,
                                f"{name}'s {n} {side} games have averaged {total:g} {unit}."))

        if m == "goals":
            both = get("Both teams scored")
            if both is not None:
                if sel == "under":
                    count(n-both, "At least one side failed to score")
                else:
                    count(both, "Both teams scored")
            average(get("Goals scored per game"), get("Goals conceded per game"), "goals per game")
        elif m == "corners":
            average(get("Corners won per game"), get("Corners conceded per game"), "corners per match")
        elif m == "btts":
            if sel == "no":
                count(get("Clean sheets"), f"{name} kept a clean sheet")
            else:
                count(get("Over 2.5 goals"), "There were at least three goals")
        elif m in ("1x2", "win_to_nil", "double_chance", "first_team", "corner_result"):
            favoured = {"1X": "home", "X2": "away"}.get(sel, sel)
            if favoured in ("home", "away"):
                if m == "corner_result":
                    won, lost = get("Corners won per game"), get("Corners conceded per game")
                    if won is not None and lost is not None and (won > lost if favoured == side else lost > won):
                        choices.append((abs(won-lost), n,
                                        f"{name} average {won:g} corners for and {lost:g} against in {n} {side} games."))
                elif m == "first_team":
                    if side == favoured and get("Failed to score") is not None:
                        count(n-get("Failed to score"), f"{name} scored")
                elif m == "win_to_nil":
                    if side == favoured and get("Won / drawn / lost"):
                        count(get("Won / drawn / lost")[0], f"{name} won")
                elif side == favoured:
                    first = get("Scored first")
                    if first and first > 50:
                        choices.append((first/100, n, f"{name} opened the scoring in {first:g}% of their {n} {side} matches."))
                    count(get("Clean sheets"), f"{name} kept a clean sheet")
                else:
                    count(get("Failed to score"), f"{name} failed to score")
            elif (m, sel) in (("1x2", "draw"), ("first_team", "none")):
                over = get("Over 2.5 goals")
                if over is not None:
                    count(n-over, "There were fewer than three goals")
            elif sel == "12" and get("Won / drawn / lost"):
                count(n-get("Won / drawn / lost")[1], "There was a winner")
        elif m == "ht_goals" and sel == "under":
            count(get("Half-time clean sheets"), f"{name} kept a first-half clean sheet")
        elif m == "ht_result" and sel == side:
            lead = get("Leading at half time")
            if lead and lead > 50:
                choices.append((lead/100, n, f"{name} led at half time in {lead:g}% of their {n} {side} games."))
    return next((text for _, _, text in sorted(choices, reverse=True)
                 if text != tip.get("stat_line")), None)


MIN_SUPPORT = 0.5


def headline(market, selection, line, home_t, away_t, home, away):
    """Only cite venue records where a majority support the selection."""
    return _headline(market, selection, line, home_t, away_t, home, away)[0]


def _headline(market, selection, line, home_t, away_t, home, away):
    facts = []
    for side, team, name in (("home", home_t, home), ("away", away_t, away)):
        def get(stem):
            return _v(team, stem + "_" + side)

        n = get("seasonMatchesPlayed")
        if not n or n < 1:
            continue
        if market == "goals" and line in (1.5, 2.5, 3.5):
            hits = get(f"seasonOver{int(line*10)}Num")
            if selection == "under" and hits is not None:
                hits = n - hits
            event = f"There were {selection} {line} goals"
        elif market == "btts":
            hits = get("seasonBTTS")
            event = "Both teams scored"
            if selection == "no" and hits is not None:
                hits = n - hits
                event = "At least one side failed to score"
        elif market == "1x2":
            if selection == "draw":
                hits, event = get("seasonDrawsNum"), "The teams finished level"
            elif selection == side:
                hits, event = get("seasonWinsNum"), f"{name} won"
            else:
                hits, event = get("seasonLossesNum"), f"{name} lost"
        elif market == "win_to_nil":
            if selection == side:
                hits, event = get("seasonCS"), f"{name} kept a clean sheet"
            else:
                hits, event = get("seasonFTS"), f"{name} failed to score"
        else:
            continue
        if hits is not None and MIN_SUPPORT < hits/n <= 1:
            owner = "their" if event.startswith(name + " ") else f"{name}'s"
            facts.append((hits/n, f"{event} in {hits} of {owner} {n} {side} games."))
    if not facts:
        return None, 0.
    return " ".join(text for _, text in facts), sum(p for p, _ in facts)/len(facts)


def builder_headline(legs, home_t, away_t, home, away):
    """One line for a builder: the leg its own numbers back most strongly.

    Taking the first leg is what produced the contradictions. Three stats in
    one sentence reads as padding, so it is still one leg, just the right one.
    """
    best, best_support = None, MIN_SUPPORT
    for leg in legs or []:
        text, support = _headline(leg.get("market"), leg.get("selection"),
                                  leg.get("line"), home_t, away_t, home, away)
        if text and support > best_support:
            best, best_support = text, support
    return best


def resolve(team_id, fallback, competition):
    """Pick the stats a European tie should be read from.

    Six league-phase games is not a sample. Where we hold the club's domestic
    league, those numbers are used and the source is named on the page, so the
    reader knows they are looking at Premier League form rather than six games
    of Champions League.
    """
    if not competition.startswith("Europe "):
        return fallback, None
    hit = team_index().get(team_id)
    if hit:
        return hit[0], hit[1]
    return fallback, competition
