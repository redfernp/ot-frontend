import unittest

import international
from pipeline import pick_bankers, pick_two


def bet(market, p, odds=1.6, selection="home"):
    return dict(market=market, selection=selection, line=None, odds=odds, p=p)


class MainBetsTest(unittest.TestCase):
    def test_most_likely_placeable_core_even_when_also_confidence_pick(self):
        for market in ("1x2", "goals", "btts", "double_chance"):
            winner = bet(market, .68, 1.5)
            self.assertIs(pick_two([bet("corners", .9), bet("cards", .8),
                                    bet("players", .78), winner])[1], winner)

    def test_no_specialist_or_opposite_side_fallback(self):
        self.assertIsNone(pick_two([bet("corners", .7), bet("1x2", .75, 1.2),
                                    bet("1x2", .15, 5, "away")])[1])
        self.assertEqual(pick_two([bet("team_corners", .82)]), (None, None))
        self.assertIsNone(pick_two([bet("goals", .6, 16)])[1])

    def test_bankers(self):
        bets = [dict(match_id=1, market=m, model_prob=p)
                for m, p in [("corners", .9), ("goals", .7)]]
        self.assertEqual(pick_bankers([dict(banker_candidates=bets)]), bets[1:])

    def test_international_keeps_short_prices_in_table_only(self):
        rows, pick = international.markets(dict(home_name="A", away_name="B",
                                                 odds_ft_1=1.2, odds_ft_x=5, odds_ft_2=9))
        self.assertEqual(len(rows), 3)
        self.assertIsNone(pick)
