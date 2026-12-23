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
