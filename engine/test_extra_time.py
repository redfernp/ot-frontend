"""Tips settle on 90 minutes plus stoppage time, never on extra time."""
import tempfile
import unittest
from unittest.mock import patch

import extra_time
import footystats
import markets
import results
import settle
import store


def goals(times, start):
    return [dict(player_id=start + i, time=t, type="Header") for i, t in enumerate(times)]


def played(home, away, **extra):
    """A completed match in the feed's shape, from its goal times."""
    return dict(dict(
        id=1, date_unix=100, status="complete", extra_time=1, penalty_shootout=0,
        homeGoalCount=len(home), awayGoalCount=len(away), totalGoalCount=len(home) + len(away),
        homeGoals=home, awayGoals=away, goal_timings_recorded=1, card_timings_recorded=1,
        team_a_goal_details=goals(home, 10), team_b_goal_details=goals(away, 20),
        team_a_corners=6, team_b_corners=5, totalCornerCount=11,
        team_a_yellow_cards=1, team_a_red_cards=0, team_b_yellow_cards=2, team_b_red_cards=0,
        team_a_cards_num=0, team_b_cards_num=0, team_a_card_details=[], team_b_card_details=[],
    ), **extra)


# Real feed rows. Juventus 3-2 Galatasaray was 3-0 after 90 minutes.
JUVENTUS = played(["37", "70", "82"], ["105+1", "119"], ht_goals_team_a=1, ht_goals_team_b=1,
                  goals_2hg_team_a=2, goals_2hg_team_b=1, team_a_goals_90min=3, team_b_goals_90min=0)


class ExtraTimeTest(unittest.TestCase):
    def outcome(self, match, market, selection, line=None):
        return markets.settle_one(market, match, selection, line)

    def test_minutes(self):
        self.assertEqual([extra_time.base_minute(t) for t in ("90+3", "91", "105+1", 45, "-1", None, "")],
                         [90, 91, 105, 45, None, None, None])
        self.assertEqual(extra_time.score_at_90(played(["90+3"], ["91", "105+1"])), (1, 0))

    def test_goal_markets_use_90_minutes(self):
        for market, selection, line, expected in (
                ("btts", "yes", None, "lost"), ("btts", "no", None, "won"),
                ("goals", "over", 3.5, "lost"), ("goals", "under", 3.5, "won"),
                ("correct_score", "3-0", None, "won"), ("win_to_nil", "home", None, "won"),
                ("winning_margin", "home", 3, "won"), ("team_total", "away_over", .5, "lost"),
                ("team_score", "away", 1, "lost"), ("goal_range", "2-3", None, "won"),
                ("odd_even", "odd", None, "won"), ("first_team", "home", None, "won")):
            with self.subTest(market=market, selection=selection):
                self.assertEqual(self.outcome(JUVENTUS, market, selection, line), expected)

    def test_winner_in_extra_time_is_a_draw(self):
        match = played(["50", "107"], ["66"])
        self.assertEqual(self.outcome(match, "1x2", "draw"), "won")
        self.assertEqual(self.outcome(match, "1x2", "home"), "lost")
        self.assertEqual(self.outcome(match, "double_chance", "12"), "lost")
        self.assertEqual(self.outcome(match, "dnb", "home"), "void")

    def test_bet_builder(self):
        legs = [dict(market="1x2", selection="home"), dict(market="goals", selection="under", line=3.5)]
        self.assertEqual(self.outcome(JUVENTUS, "bet_builder", legs), "won")
        with self.assertRaises(markets.Unsettleable):
            self.outcome(JUVENTUS, "bet_builder", legs + [dict(market="corners", selection="over", line=8.5)])

    def test_halves_ignore_the_feed_fields(self):
        # The feed puts the 105+1 goal in the first half: 1-1 instead of 1-0.
        self.assertEqual(self.outcome(JUVENTUS, "ht_result", "home"), "won")
        self.assertEqual(self.outcome(JUVENTUS, "ht_goals", "under", 1.5), "won")
        self.assertEqual(self.outcome(JUVENTUS, "sh_goals", "under", 2.5), "won")
        self.assertEqual(self.outcome(JUVENTUS, "sh_result", "home"), "won")
        stoppage = played(["45+2"], ["46"])
        self.assertEqual(self.outcome(stoppage, "ht_result", "home"), "won")
        self.assertEqual(self.outcome(stoppage, "sh_result", "away"), "won")

    def test_scorers(self):
        self.assertEqual(self.outcome(JUVENTUS, "anytime_scorer", 10), "won")
        self.assertEqual(self.outcome(JUVENTUS, "anytime_scorer", 20), "lost")
        self.assertEqual(self.outcome(JUVENTUS, "first_scorer", 10), "won")
        self.assertEqual(self.outcome(played(["91"], []), "first_scorer", 10), "lost")
        self.assertEqual(self.outcome(played(["91"], []), "first_team", "none"), "won")
        for broken in ([], [dict(player_id=10, time=None)]):
            match = played(["20"], [], team_a_goal_details=broken)
            self.assertEqual(self.outcome(match, "1x2", "home"), "won")
            for market in ("anytime_scorer", "first_scorer"):
                with self.assertRaises(markets.Unsettleable):
                    self.outcome(match, market, 10)

    def test_corners_and_cards_are_not_settled(self):
        for market, selection, line in (("corners", "over", 8.5), ("corner_result", "home", None),
                                        ("cards", "over", 2.5), ("player_card", 10, None)):
            with self.subTest(market=market), self.assertRaises(markets.Unsettleable):
                self.outcome(JUVENTUS, market, selection, line)

    def test_penalties(self):
        match = played(["20"], ["90+4"], penalty_shootout=1, team_a_penalty_shootout_goals=5,
                       team_b_penalty_shootout_goals=4)
        self.assertEqual(self.outcome(match, "1x2", "draw"), "won")
        self.assertEqual(settle.score_text(match), "1-1")
        goalless = played([], [], penalty_shootout=1)
        self.assertEqual(self.outcome(goalless, "btts", "no"), "won")
        self.assertEqual(self.outcome(goalless, "correct_score", "0-0"), "won")

    def test_no_extra_time_is_untouched(self):
        for flag in (0, None, "0"):
            match = played(["-1", "-1"], ["-1"], extra_time=flag)
            self.assertIs(extra_time.at_90(match), match)
            self.assertEqual(self.outcome(match, "1x2", "home"), "won")
            self.assertEqual(self.outcome(match, "corners", "over", 8.5), "won")
            self.assertEqual(settle.score_text(match), "2-1")
        # Goals after the 90th minute mean extra time even if the flag is late.
        self.assertEqual(self.outcome(played(["93"], [], extra_time=0), "1x2", "draw"), "won")

    def test_missing_goal_times_are_not_guessed(self):
        for match in (played(["-1", "-1"], ["-1"]), played(["20", None], []),
                      played(["20"], [], homeGoalCount=2), played([], [], awayGoalCount=1, awayGoals=None),
                      dict(JUVENTUS, team_b_goals_90min=1)):
            self.assertIsNone(extra_time.score_at_90(match))
            for market, selection, line in (("1x2", "home", None), ("goals", "over", 1.5), ("btts", "yes", None)):
                with self.assertRaises(markets.Unsettleable):
                    self.outcome(match, market, selection, line)

    def test_feed_match_is_not_changed(self):
        before = repr(JUVENTUS)
        extra_time.at_90(JUVENTUS)
        self.assertEqual(repr(JUVENTUS), before)

    def test_settle_job(self):
        def run(match):
            tips = [store.make_tip(match, "btts", "yes", 1.8), store.make_tip(match, "goals", "over", 2, line=2.5)]
            with tempfile.TemporaryDirectory() as tmp, patch.object(store, "TIPS_DIR", tmp), \
                    patch("settle.footystats.match", return_value=match), patch("settle.record.build"):
                store.add_tips("day", tips)
                return settle.run(verbose=False), [t for _, _, t in store.all_tips()]
        stats, tips = run(JUVENTUS)
        self.assertEqual(stats["settled"], 2)
        self.assertEqual([t["result"] for t in tips], ["lost", "won"])
        self.assertEqual(tips[0]["note"], "FT 3-0, 3-2 after extra time")
        stats, tips = run(played(["-1"], ["-1"]))
        self.assertEqual((stats["settled"], stats["unsettleable"]), (0, 2))
        self.assertEqual({t["status"] for t in tips}, {store.PENDING})

    def test_results_files(self):
        def score(match):
            row = results.compact(match)
            return row["hg"], row["ag"]
        self.assertEqual(score(JUVENTUS), (3, 0))
        # todays-matches sends the goal times as JSON text.
        self.assertEqual(score(dict(JUVENTUS, homeGoals='["37","70","82"]', awayGoals='["105+1","119"]')), (3, 0))
        self.assertEqual(score(played(["91"], [], homeGoals='["91"]', awayGoals="[]", extra_time=0)), (0, 0))
        self.assertEqual(score(played(["20"], [], homeGoals="?", awayGoals="[]")), (None, None))
        self.assertEqual(score(played(["-1"], [])), (None, None))
        self.assertEqual(score(played(["-1"], [], extra_time=0)), (1, 0))


class ClubNameTest(unittest.TestCase):
    def test_renamed_everywhere_a_name_comes_in(self):
        rows = footystats.rename_clubs(dict(data=[dict(home_name="FC Avan Academy", away_name="Celje", homeID=1362)]))
        self.assertEqual(rows["data"][0], dict(home_name="Ararat-Armenia", away_name="Celje", homeID=1362))
        one = footystats.rename_clubs(dict(data=dict(name="FC Avan Academy", cleanName="FC Avan Academy")))
        self.assertEqual(set(one["data"].values()), {"Ararat-Armenia"})
        for other in (dict(success=False), dict(data=None), [], dict(data=[1, None])):
            self.assertEqual(footystats.rename_clubs(other), other)


if __name__ == "__main__":
    unittest.main()
