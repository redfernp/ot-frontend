import time
import unittest
from unittest.mock import patch

import build_registry
import market_anchor
import pipeline
import statpack


class RegistryTest(unittest.TestCase):
    def test_calendar_switch_and_lower_new_id(self):
        def league(country, name, seasons):
            return dict(country=country, name=name,
                        season=[dict(year=y, id=i) for y, i in seasons])

        data = [
            league("Kenya", "Kenya Kenyan Premier League", [(20252026, 17959), (20262027, 17940)]),
            league("Argentina", "Argentina Primera Division", [(20202021, 100), (2026, 90)]),
            league("International", "International AFC Asian Cup", [(2027, 45)]),
        ]
        for country in ("Congo DR", "Benin", "Mauritius"):
            data.append(league(country, country, [(2026, 1)]))
        result = build_registry.registry(data)
        self.assertEqual(result["count"], 3)
        by_country = {lg["country"]: lg for lg in result["leagues"]}
        kenya = by_country["Kenya"]
        self.assertEqual(kenya["current_season_id"], 17940)
        self.assertEqual(kenya["previous_season_id"], 17959)
        self.assertEqual(kenya["slug"], "kenya-premier-league")
        self.assertEqual(kenya["category_ids"], build_registry.CATEGORY_IDS["Kenya Premier League"])
        self.assertEqual(by_country["Argentina"]["current_season_id"], 90)
        self.assertTrue(by_country["International"]["deferred"])

    def test_tiers(self):
        tier = build_registry.tier_for
        self.assertEqual(tier("England Championship"), 1)
        self.assertEqual(tier("Scotland League Two"), 2)
        self.assertEqual(tier("International World Cup", "Japan", "Wales"), 1)
        self.assertEqual(tier("International World Cup", "Japan", "Canada"), 3)
        for name in build_registry.STAT_PACK_NAMES.values():
            self.assertEqual(tier(name), 3)
        slugs = [slug for rule in build_registry.tier_rules() for slug in rule["categories"]]
        self.assertEqual(len(set(slugs)), len(slugs))
        for league in pipeline.load_leagues():
            self.assertEqual(league["tier"], tier(league["name"]))

    def test_registry(self):
        leagues = pipeline.load_leagues()
        self.assertEqual(len(set(lg["slug"] for lg in leagues)), len(leagues))
        self.assertFalse(any(lg["country"] in build_registry.DEFERRED for lg in leagues))
        self.assertEqual({lg["name"] for lg in leagues if lg.get("stat_pack")},
                         set(build_registry.STAT_PACK_NAMES.values()))
        for lg in leagues:
            self.assertTrue(lg["category_ids"], lg["name"])
            self.assertEqual(lg["full_name"], build_registry.FULL_NAMES[lg["name"]])

    def test_national_league_match_pages(self):
        league = next(lg for lg in pipeline.load_leagues() if lg["name"] == "England National League")
        self.assertTrue(statpack.is_big_game(league["name"], 1, 2))
        self.assertFalse(statpack.is_big_game("England National League North", 1, 2))
        fx = dict(status="incomplete", date_unix=time.time() + 3600,
                  odds_ft_1=2, odds_ft_x=3, odds_ft_2=4, odds_btts_yes=1.6)
        self.assertTrue(pipeline.priced(fx))
        for field in ("odds_ft_1", "odds_ft_x", "odds_ft_2"):
            rows = [dict(status="complete")] * 40 + [dict(fx, **{field: 0})]
            with patch.object(pipeline, "season_matches", return_value=rows):
                self.assertEqual(pipeline.run(only_season=league["current_season_id"],
                                              dry_run=True, verbose=False), [])

    def test_no_result_price_no_page_even_if_other_odds_exist(self):
        fx = dict(status="incomplete", date_unix=time.time() + 3600,
                  odds_ft_1=2, odds_ft_x=3, odds_ft_2=4, odds_btts_yes=1.6)
        for missing in (0, 1, None, "NaN", "inf"):
            self.assertFalse(pipeline.priced(dict(fx, odds_ft_1=missing)))
        with patch.object(pipeline, "season_matches") as matches, patch.object(pipeline.model, "DixonColes") as dc:
            matches.return_value = [dict(status="complete")] * 40 + [dict(fx, odds_ft_x=0)]
            sid = pipeline.load_leagues()[0]["current_season_id"]
            self.assertEqual(pipeline.run(only_season=sid, dry_run=True, verbose=False), [])
            dc.assert_not_called()
            matches.return_value = [dict(status="complete")] * 39 + [fx]
            self.assertEqual(pipeline.run(only_season=sid, dry_run=True, verbose=False), [])
            dc.assert_not_called()

    def test_comparison_preferred_and_complete_feed_line_used_if_missing(self):
        fx = dict(odds_ft_1=2, odds_ft_x=3, odds_ft_2=4, odds_ft_under25=2, odds_ft_over25=2)
        ft, under, nf, nt = market_anchor.targets(pipeline.anchor_quotes(fx, None))
        self.assertEqual((nf, nt, under), (1, 1, .5))
        self.assertAlmostEqual(ft[0], 6/13)
        comparison = {"FT Result": {key: {"a": 3} for key in ("Home", "Draw", "Away")}}
        ft, _, _, _ = market_anchor.targets(pipeline.anchor_quotes(fx, comparison))
        self.assertAlmostEqual(ft[0], 1/3)
        self.assertNotIn("Goals Over/Under", comparison)

    def test_match_pagination(self):
        with patch.object(pipeline.footystats, "get", side_effect=[
            {"data": [1], "pager": {"max_page": 2}}, {"data": [2]}
        ]):
            self.assertEqual(pipeline.season_matches(1), [1, 2])
