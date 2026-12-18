"""Cross-check full-time builder events against settlement and the market table."""
import json
from pathlib import Path
import unittest

import numpy as np

import betbuilder as bb
import insight
import markets
import model


class BuilderStageOne(unittest.TestCase):
    def setUp(self):
        self.grid = model.score_grid(1.7, 1.1, -.06)
        legs = bb.web_payload(self.grid, "Home", "Away")["legs"]
        self.web = {leg["label"]: leg for leg in legs}
        self.assertEqual(len(self.web), 37)

    def test_settlement_and_masks_on_every_score(self):
        x, y, total = bb._masks(self.grid)
        checked = 0
        for market, selection, line, fn in bb.LEG_SPECS:
            if market not in ("winning_margin", "goal_range") and not (
                    market == "team_total" and line in (.5, 2.5)):
                continue
            leg = dict(market=market, selection=selection, line=line)
            label = bb.label(leg, "Home", "Away")
            web = self.web[label]
            mask = fn(x, y, total)
            np.testing.assert_array_equal(mask, bb._mask(self.grid, web["spec"]))
            self.assertAlmostEqual(web["p"], self.grid[mask].sum(), places=8)
            for h, a in np.ndindex(mask.shape):
                match = dict(homeGoalCount=h, awayGoalCount=a, status="complete")
                expected = markets.WON if mask[h, a] else markets.LOST
                self.assertEqual(markets.settle_one(market, match, selection, line), expected)
            checked += 1
        self.assertEqual(checked, 11)

    def test_single_leg_table_and_joint(self):
        rows = {r["selection"]: r["prob"] for r in insight.probability_table(self.grid, "Home", "Away")}
        self.assertEqual(self.web["0 to 1 goals"]["p"], rows["Under 1.5 goals"])
        self.assertEqual(self.web["4 or more goals"]["p"], rows["Over 3.5 goals"])
        for team in ("Home", "Away"):
            for n in (1, 3):
                self.assertAlmostEqual(self.web[f"{team} under {n-.5} goals"]["p"],
                                       1-rows[f"{team} to score {n}+"])
        self.assertAlmostEqual(sum(l["p"] for l in self.web.values() if l["group"] == "Goal ranges"), 1)
        win = self.web["Home to win by 2 or more goals"]["spec"]
        band = self.web["2 to 3 goals"]["spec"]
        self.assertAlmostEqual(bb._region(self.grid, win, band), self.grid[2, 0] + self.grid[3, 0])
        self.assertEqual(bb._region(self.grid, win, self.web["0 to 1 goals"]["spec"]), 0)
        legs = [dict(market="winning_margin", selection="home", line=2),
                dict(market="goal_range", selection="2-3")]
        for h, a, outcome in [(2, 0, markets.WON), (2, 1, markets.LOST), (4, 0, markets.LOST)]:
            match = dict(status="complete", homeGoalCount=h, awayGoalCount=a)
            self.assertEqual(markets.settle_one("bet_builder", match, legs), outcome)

    def test_published_limits(self):
        seen = set()
        for rates in [(1.7, 1.1), (2.9, .8), (.8, 2.9), (1., 1.)]:
            grid = model.score_grid(*rates)
            eligible = {(l["market"], l["selection"], l["line"]): l["mask"] for l in bb.legs_for(grid)}
            for builder in bb.build(grid, "Home", "Away", top=10000):
                masks = []
                for leg in builder["legs"]:
                    key = (leg["market"], leg["selection"], leg["line"])
                    seen.add(key[0])
                    masks.append(eligible[key])
                    self.assertGreaterEqual(grid[masks[-1]].sum(), bb.MIN_LEG_PROB)
                self.assertEqual(len(set(map(bb.group_of, builder["legs"]))), len(masks))
                joint = grid[np.logical_and.reduce(masks)].sum()
                self.assertTrue(bb.MIN_JOINT <= joint <= bb.MAX_JOINT)
                for i in range(len(masks)):
                    rest = grid[np.logical_and.reduce(masks[:i]+masks[i+1:])].sum()
                    self.assertLessEqual(joint/rest, bb.MAX_CONDITIONAL)
        self.assertTrue({"winning_margin", "goal_range", "team_total"} <= seen)

    def test_archived_grid(self):
        folder = Path(__file__).parent / "data"
        fx = json.loads((folder / "fixtures/2026-12-14.json").read_text(encoding="utf8"))["fixtures"][0]
        extra = json.loads((folder / "archived-match-copy.json").read_text())[str(fx["match_id"])]["extra_legs"]
        grid = np.array(fx["builder"]["grid"]).reshape(self.grid.shape)
        self.assertEqual(len(extra), 11)
        for leg in extra:
            self.assertAlmostEqual(bb._region(grid/grid.sum(), leg["spec"]), leg["p"], delta=.00006)
