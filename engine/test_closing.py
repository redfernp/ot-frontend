import tempfile
import unittest
from unittest.mock import patch

import closing
import settle
import store


class ClosingTest(unittest.TestCase):
    def test_round_trip(self):
        match = dict(id=123, date_unix=100, status="complete", homeGoalCount=2, awayGoalCount=1,
                     odds_ft_1=2, odds_comparison={"FT Result": {
                         "Home": {"a": 2}, "Draw": {"a": 3}, "Away": {"a": 4}}})
        tip = store.make_tip(match, "1x2", "home", 2.2, model_prob=.55)
        closing.publish(tip, match["odds_comparison"], "odds_ft_1", "first")
        public = closing.page_tip(tip, .55)
        self.assertNotIn("line_history", public)
        self.assertEqual(public["price"], 1.82)
        with tempfile.TemporaryDirectory() as tmp, patch.object(store, "TIPS_DIR", tmp), \
                patch("settle.footystats.match", return_value=match), patch("settle.record.build"):
            store.add_tips("day", [tip])
            store.add_tips("day", [dict(tip, price=3)])
            self.assertEqual(settle.run(verbose=False)["settled"], 1)
            self.assertEqual(settle.run(verbose=False)["settled"], 0)
            saved = next(store.all_tips())[2]
            self.assertEqual(saved["profit"], 1.2)
            self.assertEqual(saved["line_history"]["quote_clv_pct"], 10)
            self.assertEqual(saved["line_history"]["fair_price_clv_pct"], 0)
            self.assertNotIn('"a"', str(saved["line_history"]))

    def test_no_invented_comparison(self):
        for market in ("bet_builder", "goals"):
            tip = dict(market=market, selection=[] if market == "bet_builder" else "over",
                       price=3, line=2.5)
            closing.publish(tip, {}, None, "first")
            closing.settle(tip, {})
            self.assertNotIn("quote_clv_pct", tip["line_history"])
        legacy = {}
        closing.settle(legacy, {})
        self.assertEqual(legacy, {})
