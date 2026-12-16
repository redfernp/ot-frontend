import unittest

from pipeline import hub_picks


class HubTest(unittest.TestCase):
    def test_only_top_rows_with_match_pages(self):
        def row(group, prob):
            return dict(group=group, selection=str(prob), prob=prob)

        fx = dict(stat_pack=None, probabilities=[
            row("Corners", .65), row("Corners", .8), row("Team goals", .7),
            row("Double chance", .9), row("Match result", .85), row("Win to nil", .4),
        ], player_props={"rows": [
            row("Anytime goalscorer", .35), row("Anytime goalscorer", .45), row("Cards", .7)
        ]})
        self.assertEqual(hub_picks(fx), [])
        fx["stat_pack"] = {"games": 10}
        picks = hub_picks(fx)
        self.assertEqual(len(picks), 5)
        self.assertEqual({p["market"]: p["selection"] for p in picks}, {
            "Corners": "0.8", "Team goals": "0.7", "Double chance": "0.9",
            "Win to nil": "0.4", "Anytime goalscorer": "0.45",
        })
        fx["player_props"] = None
        self.assertEqual(len(hub_picks(fx)), 4)
