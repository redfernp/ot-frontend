"""Offline regression checks for the market anchor. Run python -m unittest test_anchor."""
import unittest

import numpy as np
from scipy.special import expit, logit

import betbuilder
import fit_anchor
import market_anchor as anchor
import model


def prices(names, probabilities, count):
    return {key: {str(i): str(1 / (1.05*p)) for i in range(count)}
            for key, p in zip(names, probabilities)}


class AnchorTests(unittest.TestCase):
    def setUp(self):
        self.grid = model.score_grid(1.16, .81, -.12)
        self.ft = np.array([.214, .266, .520])
        self.odds = {"FT Result": prices(["Home", "Draw", "Away"], self.ft, 14),
                     "Goals Over/Under": prices(["Under 2.5", "Over 2.5"], [.517, .483], 3)}

    def test_complete_books_only(self):
        group = {"a": {"1": "2", "2": "4", "3": "nan", "4": "3"},
                 "b": {"1": "2", "2": "2", "3": "2", "5": "2"}}
        p, n = anchor.consensus(group, ["a", "b"])
        self.assertEqual(n, 2)
        np.testing.assert_allclose(p, [.4, .6])

    def test_market_and_builder(self):
        g, info = anchor.apply(self.grid, self.odds, 1, [0, 0, 0])
        self.assertEqual(info["result_books"], 14)
        np.testing.assert_allclose(anchor.result(g), self.ft)
        self.assertAlmostEqual(g[anchor.UNDER].sum(), .517)
        self.assertEqual(model.correct_scores(g, 1)[0][0], "1-1")
        win = {"k": "res", "v": "a"}
        over = {"k": "tot", "o": True, "n": 2.5}
        joint = betbuilder._region(g, win, over)
        self.assertAlmostEqual(joint, g[(anchor.AWAY > anchor.HOME) & ~anchor.UNDER].sum())
        self.assertGreater(abs(joint - .52*.483), .01)

    def test_dynamic_blend(self):
        g, info = anchor.apply(self.grid, self.odds, 2, [.1, .3, .2])
        self.assertAlmostEqual(info["result_k"], .3)
        self.assertAlmostEqual(info["total_k"], .6)
        p = expit(.7*logit(self.ft) + .3*logit(anchor.result(self.grid)))
        np.testing.assert_allclose(anchor.result(g), p/p.sum())
        u = expit(.4*logit(.517) + .6*logit(self.grid[anchor.UNDER].sum()))
        self.assertAlmostEqual(g[anchor.UNDER].sum(), u)

    def test_missing_and_model_endpoints(self):
        self.assertIs(anchor.apply(self.grid, None, 1, [0, 0, 0])[0], self.grid)
        self.assertIs(anchor.apply(self.grid, self.odds, 1, [1, 0, 0])[0], self.grid)
        del self.odds["FT Result"]["Draw"]
        g, info = anchor.apply(self.grid, self.odds, 1, [0, 0, 0])
        self.assertEqual(info["result_k"], 1.)
        np.testing.assert_allclose(anchor.result(g), anchor.result(self.grid))
        self.assertAlmostEqual(g[anchor.UNDER].sum(), .517)

    def test_bounded_rho(self):
        g = anchor._joint(np.array([.47, .06, .47]), .8)
        self.assertTrue((g >= 0).all())
        self.assertAlmostEqual(g.sum(), 1)
        self.assertAlmostEqual(g.trace(), .06)
        self.assertAlmostEqual(g[anchor.UNDER].sum(), .8)

    def test_fit_can_choose_either_endpoint(self):
        for score, expected in [((0, 3), 0.), ((1, 0), 1.)]:
            fx = dict(date_unix=0, homeGoalCount=score[0], awayGoalCount=score[1])
            row = fit_anchor.sample(fx, self.grid, self.odds, 1)
            params = fit_anchor.fit(fit_anchor.arrays([row]))
            self.assertAlmostEqual(params[0], expected, places=5)


if __name__ == "__main__":
    unittest.main()
