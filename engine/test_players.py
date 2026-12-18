import math
import unittest
from unittest.mock import patch

import markets
import model
import players


class PlayerTest(unittest.TestCase):
    def test_paged_conditional_prices(self):
        p = dict(id=11, club_team_id=1, full_name="A", appearances_overall=8, position="Forward",
                 minutes_played_overall=480, goals_overall=1, cards_overall=1)
        other = dict(p, id=22, club_team_id=2, minutes_played_overall=0)
        pages = [dict(pager=dict(current_page=i, max_page=2), data=[row])
                 for i, row in enumerate([other, p], 1)]
        with patch("players.footystats.get", side_effect=pages):
            squads = players.squads(123)
        fx = dict(homeID=1, awayID=2)
        grid = model.score_grid(1.3, 1.2)
        props = players.build(grid, squads, [fx]*16, fx)
        rows = {r["market"]: r for r in props["rows"]}
        self.assertEqual(len(props["rows"]), 3)
        self.assertEqual(rows["player_card"]["expected_minutes"], 75)
        self.assertEqual(rows["player_card"]["start_rate"], .5)
        self.assertAlmostEqual(rows["player_card"]["prob"], 1 - math.exp(-75/480))
        self.assertLess(rows["first_scorer"]["prob"], rows["anytime_scorer"]["prob"])
        self.assertIsNone(players.build(grid, {}, [fx], fx))
        self.assertIsNone(players.build(grid, squads, [], fx))

    def test_minutes_and_shrinkage(self):
        def player(minutes, apps, events, position="Forward"):
            return dict(minutes_played_overall=minutes, appearances_overall=apps,
                        position=position, goals_overall=events, cards_overall=events)
        for minutes, apps in [(12, 1), (25, 1), (269, 5)]:
            self.assertFalse(players.eligible(player(minutes, apps, 1)))
        self.assertTrue(players.eligible(player(270, 10, 0)))
        a, b = player(450, 6, 5), player(1350, 15, 1)
        priors = players.position_rates({1: {1: a, 2: player(12, 1, 1)},
                                         2: {3: b, 4: player(900, 10, 0, "Defender")}})
        for event in ("cards_overall", "goals_overall"):
            self.assertAlmostEqual(priors["Forward", event], 6/1800)
            self.assertAlmostEqual(players.rate(a, event, priors), 8/1350)
            self.assertAlmostEqual(players.rate(b, event, priors), 4/2250)
            self.assertEqual(players.rate(player(900, 10, 0, "Defender"), event, priors), 0)

    def test_card_detail(self):
        match = dict(status="complete", card_timings_recorded=1,
                     team_a_card_details=[dict(player_id=11)], team_b_card_details=[])
        self.assertEqual(markets.settle_one("player_card", match, 11), markets.WON)
        self.assertEqual(markets.settle_one("player_card", match, 12), markets.LOST)
        del match["team_b_card_details"]
        with self.assertRaises(markets.Unsettleable):
            markets.settle_one("player_card", match, 12)

    def test_starter_duration(self):
        fx = dict(homeID=1, awayID=2)
        for minutes, apps, expected in [(404, 7, 75), (270, 10, 75), (820, 10, 82), (930, 10, 90)]:
            p = dict(id=17489, full_name="Jean-Philippe Mateta", position="Forward",
                     minutes_played_overall=minutes, appearances_overall=apps,
                     goals_overall=5, cards_overall=1)
            props = players.build(model.score_grid(1.3, 1.2), {2: {17489: p}}, [fx]*15, fx)
            self.assertEqual(len(props["rows"]), 3)
            self.assertTrue(all(r["expected_minutes"] == expected for r in props["rows"]))

    def test_display_name(self):
        p = dict(id=986483, known_as="Jules Ahoka Jules")
        self.assertEqual(players.display_name(p), "Jules Ahoka")
        self.assertEqual(players.display_name(dict(p, known_as="Updated Name")), "Updated Name")
        self.assertEqual(players.display_name(dict(p, id=1)), p["known_as"])
