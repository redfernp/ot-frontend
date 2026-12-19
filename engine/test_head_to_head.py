import unittest

from head_to_head import record


def fixture(*scores, **data):
    return dict(homeID=2, awayID=1, home_name="England", away_name="Croatia", date_unix=100,
                h2h=dict(previous_matches_ids=list(scores), **data))


def game(t, a=1, b=2, x=0, y=1):
    return dict(date_unix=t, team_a_id=a, team_b_id=b, team_a_goals=x, team_b_goals=y)


class HeadToHeadTest(unittest.TestCase):
    def test_reversed_venues_latest_five_only_and_strict_cutoff(self):
        m = fixture(game(4), game(1), game(3), game(2), game(5, x=1), game(9, x=2),
                    game(6, 2, 1, 3, 0), game(100), game(102), game(8, 1, 3), game(4))
        h = record(m, club=True)
        self.assertEqual([g["date"] for g in h["meetings"]], [9, 6, 5, 4, 3])
        self.assertEqual(h["meetings"][0]["home"], "Croatia")
        self.assertEqual(h["meetings"][1]["home"], "England")
        self.assertEqual((h["home_wins"], h["draws"], h["away_wins"], h["total"]), (5, 1, 1, 7))

    def test_missing_is_distinct_from_zero(self):
        self.assertIsNone(record({}, club=False))
        self.assertEqual(record(fixture(), club=False)["total"], 0)

    def test_aggregates_use_all_meetings_and_zero_is_a_real_count(self):
        m = fixture(game(8), previous_matches_results=dict(team_a_wins=6, team_b_wins=2,
                                                            draw=2, totalMatches=10),
                    betting_stats=dict(over25=7, over25Percentage=70, btts=0))
        h = record(m, club=True)
        self.assertEqual((h["total"], h["over25"], h["btts"]), (10, 7, 0))
        self.assertNotIn("btts", record(m, club=False))
        self.assertNotIn("over25", record(m, club=False))
