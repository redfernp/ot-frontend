import unittest
from unittest.mock import patch

import markets
import model
import players


class PlayerTest(unittest.TestCase):
    def test_paged_conditional_prices(self):
        p = dict(id=11, club_team_id=1, full_name="A", appearances_overall=2,
                 minutes_played_overall=120, goals_overall=1, cards_overall=1)
        other = dict(p, id=22, club_team_id=2, minutes_played_overall=0)
        pages = [dict(pager=dict(current_page=i, max_page=2), data=[row])
                 for i, row in enumerate([other, p], 1)]
        with patch("players.footystats.get", side_effect=pages):
            squads = players.squads(123)
        fx = dict(homeID=1, awayID=2)
        grid = model.score_grid(1.3, 1.2)
        props = players.build(grid, squads, [fx]*4, fx)
        rows = {r["market"]: r for r in props["rows"]}
        self.assertEqual(len(props["rows"]), 3)
        self.assertEqual(rows["player_card"]["expected_minutes"], 60)
        self.assertEqual(rows["player_card"]["start_rate"], .5)
        self.assertAlmostEqual(rows["player_card"]["prob"], .39346934)
        self.assertLess(rows["first_scorer"]["prob"], rows["anytime_scorer"]["prob"])
        self.assertIsNone(players.build(grid, {}, [fx], fx))
        self.assertIsNone(players.build(grid, squads, [], fx))

    def test_card_detail(self):
        match = dict(status="complete", card_timings_recorded=1,
                     team_a_card_details=[dict(player_id=11)], team_b_card_details=[])
        self.assertEqual(markets.settle_one("player_card", match, 11), markets.WON)
        self.assertEqual(markets.settle_one("player_card", match, 12), markets.LOST)
        del match["team_b_card_details"]
        with self.assertRaises(markets.Unsettleable):
            markets.settle_one("player_card", match, 12)
