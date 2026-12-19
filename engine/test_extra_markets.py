import unittest

import betbuilder
import closing
import extra_markets
import insight
import markets
import model
import pipeline
import statpack


class ExtraMarketsTest(unittest.TestCase):
    def setUp(self):
        self.fx = {field: 2 for field in pipeline.ODDS_FIELD.values()}
        self.fx.update(status="complete", ht_goals_team_a=0, ht_goals_team_b=1,
                       goals_2hg_team_a=2, goals_2hg_team_b=0, homeGoalCount=2, awayGoalCount=1,
                       totalGoalCount=3, homeGoals=["58", "71"], awayGoals=["45+2"],
                       team_a_corners=6, team_b_corners=6)
        self.grid = model.score_grid(1.7, 1.1)

    def test_all_fields_and_settlement(self):
        probabilities = model.markets_from_grid(self.grid)
        probabilities.update(extra_markets.quoted(self.fx, {}))
        self.assertEqual(len(set(pipeline.ODDS_FIELD.values())), 58)
        self.assertEqual(set(probabilities), set(pipeline.ODDS_FIELD))
        self.assertEqual(len(pipeline.candidates(probabilities, self.fx)), 58)
        for key in probabilities:
            market, selection, line = key
            self.assertIn(markets.settle_one(market, self.fx, selection, line),
                          (markets.WON, markets.LOST))
            self.assertNotIn("_", pipeline.label(*key, "A", "B"))
        rows = insight.probability_table(self.grid, "A", "B", probabilities)
        self.assertEqual(len(set((r["group"], r["selection"]) for r in rows)), 64)
        self.assertIn("Over 1.5 goals", [r["selection"] for r in rows])
        for market, selection in (("ht_result", "away"), ("sh_result", "home"),
                                  ("corner_result", "draw"), ("first_team", "away")):
            self.assertEqual(markets.settle_one(market, self.fx, selection), markets.WON)
        self.assertEqual(markets.settle_one("sh_goals", self.fx, "under", 2.5), markets.WON)

    def test_grid_identities(self):
        p = model.markets_from_grid(self.grid)
        self.assertAlmostEqual(p["first_team", "none", None], p["goals", "under", .5])
        self.assertAlmostEqual(sum(v for k, v in p.items() if k[0] == "first_team"), 1)
        self.assertAlmostEqual(p["double_chance", "12", None], 1-p["1x2", "draw", None])
        self.assertLess(p["win_to_nil", "away", None], p["1x2", "away", None])

    def test_quotes_and_missing_data(self):
        self.fx["odds_corners_under_75"] = -1
        self.assertNotIn(("corners", "over", 7.5), extra_markets.quoted(self.fx, {}))
        odds = {"Corners": {"Over 7.5": {"a": 2}, "Under 7.5": {"a": 4}}}
        p = extra_markets.quoted(self.fx, odds)
        self.assertAlmostEqual(p["corners", "over", 7.5], 2/3)
        tip = dict(market="corners", selection="over", line=7.5)
        self.assertAlmostEqual(closing.snapshot(tip, odds, 2, "now")["fair_price"], 1.5)
        self.fx.update(team_a_corners=-1, awayGoals=["58"])
        with self.assertRaises(markets.Unsettleable):
            markets.settle_one("first_team", self.fx, "home")
        with self.assertRaises(markets.Unsettleable):
            markets.settle_one("corners", self.fx, "under", 9.5)

    def test_support_is_checked_per_venue(self):
        fixture = dict(homeID=1, awayID=2, home_name="Sunderland", away_name="Palace", date_unix=2)
        def games(home, away, wins):
            return [dict(homeID=home, awayID=away, date_unix=1, status="complete",
                         team_a_corners=5, team_b_corners=4 if i < wins else 3) for i in range(7)]
        key = ("corners", "over", 8.5)
        home = games(1, 3, 2)
        text = extra_markets.venue_stat(key, fixture, home + games(3, 2, 6))
        self.assertNotIn("Sunderland", text)
        self.assertIn("6 of 7", text)
        self.assertIsNone(extra_markets.venue_stat(key, fixture, home + games(3, 2, 3)))

    def test_headline_rejects_counterevidence(self):
        h = dict(seasonMatchesPlayed_home=8, seasonOver25Num_home=4, seasonWinsNum_home=6)
        a = dict(seasonMatchesPlayed_away=7, seasonOver25Num_away=2, seasonLossesNum_away=0)
        self.assertIsNone(statpack.headline("goals", "over", 2.5, h, a, "Alpha", "Beta"))
        text = statpack.headline("goals", "under", 2.5, h, a, "Alpha", "Beta")
        self.assertIn("5 of Beta", text)
        self.assertNotIn("Alpha", text)
        legs = [dict(market="1x2", selection="home")]
        self.assertEqual(statpack.builder_headline(legs, h, a, "Alpha", "Beta"),
                         "Alpha won in 6 of their 8 home games.")

    def test_in_page_corner_prices(self):
        odds = {"Corners": {"Over 8.5": {"a": 1.5}, "Under 8.5": {"a": 2.5}},
                "Corners 1X2": {"Home": {"a": 2}, "Draw": {"a": 6}, "Away": {"a": 3}}}
        probs = model.markets_from_grid(self.grid)
        probs.update(extra_markets.quoted(self.fx, odds))
        web = betbuilder.web_payload(self.grid, "A", "B", probs)
        corners = {leg["label"]: leg["p"] for leg in web["legs"] if leg["spec"]["k"] == "corner"}
        self.assertEqual(len(corners), 10)
        self.assertAlmostEqual(corners["Over 8.5 corners"], .625)
        self.assertAlmostEqual(corners["A to win more corners"], .5)
        self.assertAlmostEqual(corners["B to win more corners"], 1/3)
        table = {r["selection"]: r["prob"] for r in insight.probability_table(self.grid, "A", "B", probs)}
        for label, p in corners.items():
            self.assertEqual(p, table[label])
            self.assertNotIn("7.5", label)
        self.assertFalse(any("corner" in spec[0] for spec in betbuilder.LEG_SPECS))
        self.assertEqual(betbuilder.corner_legs(extra_markets.quoted({}, {}), "A", "B"), [])
