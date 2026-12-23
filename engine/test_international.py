import datetime as dt
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import international as intl
import markets
import pipeline
import store


NOW = dt.datetime(2026, 12, 17, tzinfo=dt.UTC)
T = int(NOW.timestamp())


def fixture(**fields):
    return dict(dict(id=30, homeID=1, awayID=2, home_name="A", away_name="B",
                     status="incomplete", date_unix=T + 86400), **fields)


def league(name, sid):
    return dict(country="International", name="International " + name,
                season=[dict(year=2026, id=sid)])


class InternationalTest(unittest.TestCase):
    def test_paired_and_finished_previews_survive_subsequent_runs(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "fixtures" / "international.json"
            previews = [dict(stat_pack={"home": "A"}, match_id=i, kickoff_unix=k)
                        for i, k in [(1, T-90*86400), (2, T+10), (3, T+20)]]
            store.save_day(str(path), {"fixtures": previews})
            store.save_day(str(Path(tmp) / "paired-match-ids.json"), [2])
            intl.save(path.parent, [], [], NOW)
            self.assertEqual(store.load_day(path)["fixtures"], previews[:2])
            self.assertEqual(store.retained_previews(path, previews, NOW), [])

    def test_only_complete_markets(self):
        m = fixture(odds_ft_1=2, odds_ft_x=3, odds_ft_2=0, odds_ft_over25=2,
                    odds_ft_under25=1, odds_btts_yes=1.8, odds_btts_no=None)
        self.assertEqual(intl.preview(m, "Cup", {}, NOW.isoformat()), (None, None))
        m["odds_btts_no"] = 2.1
        fx, tip = intl.preview(m, "Cup", {}, NOW.isoformat())
        self.assertEqual([r["group"] for r in fx["probabilities"]], ["Both teams to score"] * 2)
        self.assertAlmostEqual(tip["model_prob"], 2.1 / 3.9)
        self.assertEqual(tip["price"], 1.8)
        self.assertEqual(fx["tips"][0]["price"], 1.86)
        self.assertNotIn("line_history", fx["tips"][0])
        self.assertEqual(markets.settle_one("btts", dict(status="complete", homeGoalCount=2, awayGoalCount=1),
                                            tip["selection"], None), markets.WON)
        self.assertFalse(fx["top_scores"])
        self.assertNotIn("builder", fx)
        self.assertNotIn("expected_goals", fx)

    def test_average_complete_books_before_removing_margin(self):
        m = fixture(odds_comparison={
            "FT Result": {"Home": {"a": 2, "b": 3, "partial": 10},
                          "Draw": {"a": 3.2, "b": 3.8}, "Away": {"a": 4, "b": 4}},
            "Goals Over/Under": {"Over 2.5": {"a": 2}, "Under 2.5": {"b": 2}},
        })
        rows, _ = intl.markets(m)
        self.assertEqual(len(rows), 3)
        self.assertAlmostEqual(sum(r["prob"] for r in rows), 1)
        self.assertAlmostEqual(rows[0]["prob"], .4 / (.4 + 1/3.5 + .25))

    def test_form_cutoff_and_minimum_per_team(self):
        games = [fixture(id=i, status="complete", date_unix=T-i, homeGoalCount=2,
                         awayGoalCount=1, homeID=1 if i < 5 else 3) for i in range(1, 6)]
        extra = [games[0], fixture(id=10, date_unix=T-10),
                 dict(games[0], id=11, date_unix=T), dict(games[0], id=12, date_unix=T+1),
                 dict(games[0], id=13, date_unix=T-intl.WINDOW-1)]
        pack, brief = intl.stats(fixture(), intl.pool(games+extra, T))
        self.assertEqual((pack["home_matches"], pack["away_matches"]), (4, 5))
        self.assertEqual(len(brief), 1)
        rows = {r["label"]: r for r in pack["sections"][0]["rows"]}
        self.assertEqual(rows["Last five (latest first)"]["home"], "WWWW")
        self.assertEqual(rows["Last five (latest first)"]["away"], "LLLLL")
        self.assertIsNone(rows["Wins"]["home"])
        self.assertEqual(rows["Goals scored"]["away"], "5")
        self.assertEqual(rows["Goals conceded"]["away"], "10")
        self.assertEqual(rows["Losses"]["away"], "5")

    def test_daily_run_without_prices_then_priced_then_removed(self):
        chosen = [league("AFC Asian Cup", 1), league("WC Qualification Asia", 2),
                  league("International Friendlies", 3), league("FIFA Club World Cup", 4)]
        games = [fixture(id=i, status="complete", date_unix=T-i, homeGoalCount=1,
                         awayGoalCount=0) for i in range(1, 6)]
        data = {1: [fixture()], 2: games[:3], 3: games[3:]}
        with tempfile.TemporaryDirectory() as tmp, patch.object(pipeline, "load_leagues", return_value=[]), \
                patch.object(pipeline, "FIXTURES_DIR", tmp), patch.object(pipeline.league_calendar, "PATH", tmp+"/league-calendar.json"), patch.object(store, "TIPS_DIR", tmp+"/tips"), \
                patch.object(intl.footystats, "get", return_value={"data": chosen}), \
                patch.object(pipeline, "season_matches", side_effect=data.__getitem__), \
                patch.object(intl.footystats, "match") as detail, \
                patch.object(pipeline.datetime, "datetime", wraps=dt.datetime) as clock:
            clock.now.return_value = NOW
            detail.return_value = {}
            self.assertEqual(pipeline.run(verbose=False), [])
            target = Path(tmp)/"international.json"
            self.assertFalse(target.exists())
            detail.return_value = dict(odds_ft_over25=2, odds_ft_under25=1.8)
            fx, = pipeline.run(verbose=False)
            self.assertEqual(fx["stat_pack"]["home_matches"], 5)
            self.assertEqual(len(fx["probabilities"]), 2)
            self.assertEqual(store.load_day(target)["fixtures"][0]["match_id"], 30)
            pipeline.run(verbose=False)
            self.assertEqual(len(list(store.all_tips())), 1)
            detail.return_value = {}
            pipeline.run(verbose=False)
            self.assertEqual(store.load_day(target)["fixtures"], [])
