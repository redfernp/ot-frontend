import datetime
import unittest

import league_calendar as lc

NOW = datetime.datetime(2026, 12, 23, tzinfo=datetime.UTC)


def match(day, week, home, away, hg=1, ag=1, status="complete"):
    when = datetime.datetime(2026, *day, 19, tzinfo=datetime.UTC).timestamp()
    return {"date_unix": when, "game_week": week, "homeID": home, "awayID": away,
            "home_name": str(home), "away_name": str(away),
            "homeGoalCount": hg, "awayGoalCount": ag, "status": status}


class MainStage(unittest.TestCase):
    rows = [match((7, 7), 0, 1, 2, 5, 5), match((9, 8), 1, 3, 4, 1, 0),
            match((12, 30), 7, 4, 3, -1, -1, "incomplete"), match((12, 31), 0, 3, 5, -1, -1, "incomplete")]

    def test_uefa_figures_start_at_the_league_phase_and_keep_knockouts(self):
        out = lc.summarise(self.rows, NOW, lc.skips_qualifying("Europe UEFA Champions League"))
        self.assertEqual((out["matches_total"], out["matches_played"], out["clubs"]), (3, 1, 3))
        self.assertEqual(out["goals_per_game"], 1.0)
        self.assertEqual(out["next_match"], "4 v 3")

    def test_other_competitions_count_every_round(self):
        self.assertFalse(lc.skips_qualifying("England FA Cup"))
        self.assertEqual(lc.summarise(self.rows, NOW)["matches_total"], 4)

    def test_no_league_phase_yet_keeps_the_qualifiers(self):
        self.assertEqual(lc.summarise(self.rows[:1], NOW, True)["matches_total"], 1)


class LastSeason(unittest.TestCase):
    league = {"name": "Spain La Liga", "current_season_year": 20262027, "previous_season_id": 7}

    def test_labels(self):
        self.assertEqual([lc.previous_label(y) for y in (20262027, 2026, None)], ["2025/26", "2025", ""])

    def test_fetched_once_then_reused(self):
        calls = []
        fetch = lambda sid: calls.append(sid) or [match((9, 1), 1, 1, 2, 2, 1)]
        first = lc.last_season(self.league, {}, fetch, NOW)
        self.assertEqual((first["season"], first["goals_per_game"], first["matches_played"]), ("2025/26", 3.0, 1))
        self.assertIs(lc.last_season(self.league, {"Spain La Liga": {"last_season": first}}, fetch, NOW), first)
        lc.last_season({**self.league, "previous_season_id": 8}, {"Spain La Liga": {"last_season": first}}, fetch, NOW)
        self.assertEqual(calls, [7, 8])

    def test_missing_or_failed_feed_gives_nothing(self):
        def broken(sid):
            raise SystemExit("feed error")
        self.assertIsNone(lc.last_season(self.league, {}, broken, NOW))
        self.assertIsNone(lc.last_season({"name": "x"}, {}, broken, NOW))


class Internationals(unittest.TestCase):
    """National-team and continental competitions: page figures without the club model."""
    league = {"name": "International Gulf Cup of Nations"}
    chosen = [{"name": "International Gulf Cup of Nations",
               "season": [{"id": 1, "year": 2024}, {"id": 3, "year": 2028}, {"id": 2, "year": 2026}]}]

    def run_one(self, feeds, league=None, chosen=None, stored=None):
        asked = []
        out = lc.internationals([league or self.league], chosen or self.chosen, stored or {},
                                lambda sid: asked.append(sid) or feeds.get(sid, []), NOW)
        return out, asked

    def test_newest_edition_with_fixtures_and_the_one_before(self):
        out, asked = self.run_one({2: [match((9, 1), 1, 1, 2, 3, 0)], 1: [match((1, 1), 1, 1, 2, 1, 1)]})
        entry = out["International Gulf Cup of Nations"]
        self.assertEqual((asked, entry["season"], entry["goals_per_game"], entry["finished"]), ([3, 2, 1], "2026", 3.0, True))
        self.assertEqual((entry["last_season"]["season"], entry["last_season"]["draw_pct"]), ("2024", 100.0))
        self.assertTrue(entry["tipped"])

    def test_long_finished_edition_is_not_fetched_again(self):
        kept = {"season_id": 3, "finished": True, "season_end": "2026-01-10T00:00+00:00"}
        out, asked = self.run_one({}, stored={"International Gulf Cup of Nations": kept})
        self.assertEqual((out["International Gulf Cup of Nations"], asked), (kept, []))

    def test_club_cup_counts_from_the_group_stage_but_shows_the_next_qualifier(self):
        name = "South America Copa Libertadores"
        qualifying = [dict(match((2, 1), 2, 1, 2, 5, 5), roundID=1)]
        groups = [dict(match((4, w), w, 3, 4, 1, 0), roundID=2) for w in range(1, 7)]
        ahead = [dict(match((12, 30), 0, 7, 8, -1, -1, "incomplete"), roundID=1)]
        chosen = [{"name": name, "season": [{"id": 1, "year": 2025}, {"id": 2, "year": 2026}]}]
        out, _ = self.run_one({2: ahead, 1: qualifying + groups}, {"name": name}, chosen)
        self.assertEqual((out[name]["matches_played"], out[name]["next_match"]), (0, "7 v 8"))
        self.assertFalse(out[name]["tipped"])
        self.assertEqual((out[name]["last_season"]["matches_played"], out[name]["last_season"]["goals_per_game"]), (6, 1.0))

    def test_extra_time_goals_are_left_out_when_the_feed_forgets_the_flag(self):
        rows = [dict(match((7, 1), 1, 1, 2, 2, 1), homeGoals=["90+5", "91"], awayGoals=["25"])]
        self.assertEqual(lc.edition("x", rows, NOW)["draw_pct"], 100.0)

    def test_postponed_event_names_no_next_game_and_old_world_cups_are_left_out(self):
        rows = [match((12, 29), 1, 5, 6, -1, -1, "suspended"), match((12, 30), 1, 7, 8, -1, -1, "incomplete")]
        entry = lc.edition("x", rows, NOW)
        self.assertEqual((entry["next_match"], entry["next_kickoff"], entry["finished"]), (None, None, False))
        self.assertEqual(lc.edition("x", rows[1:], NOW)["next_match"], "7 v 8")
        self.assertEqual(self.run_one({}, {"name": "International FIFA World Cup 2022 Qatar"})[0], {})


class ScoreAt90(unittest.TestCase):
    def test_extra_time_goals_do_not_count(self):
        m = dict(match((9, 1), 0, 1, 2, 3, 2), extra_time=1,
                 homeGoals=["37", "90+3", "105+1"], awayGoals=["82", "90"])
        self.assertEqual(lc.score_at_90(m), (2, 2))
        out = lc.summarise([m], NOW)
        self.assertEqual((out["draw_pct"], out["goals_per_game"]), (100.0, 4.0))

    def test_full_score_without_extra_time_or_with_missing_times(self):
        self.assertEqual(lc.score_at_90(match((9, 1), 0, 1, 2, 2, 1)), (2, 1))
        m = dict(match((9, 1), 0, 1, 2, 3, 2), extra_time=1, homeGoals=["37"], awayGoals=[])
        self.assertEqual(lc.score_at_90(m), (3, 2))


if __name__ == "__main__":
    unittest.main()
