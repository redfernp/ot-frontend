import json
from pathlib import Path
import unittest

import statpack


class BriefTest(unittest.TestCase):
    def setUp(self):
        path = Path(__file__).parent / "data/fixtures/2026-12-14.json"
        self.fx = json.loads(path.read_text(encoding="utf8"))["fixtures"][0]
        self.pack = self.fx["stat_pack"]

    def test_existing_fixture(self):
        result = statpack.stats_brief(self.pack, self.fx["match_id"], self.fx["tips"][0])
        archive = Path(__file__).parent / "data/archived-match-copy.json"
        saved = json.loads(archive.read_text())[str(self.fx["match_id"])]
        self.assertEqual(result, saved["stats_brief"])
        tip = self.fx["tips"][0]
        self.assertEqual(statpack.card_stat(self.pack, tip), saved["card_stat"])
        self.assertNotEqual(saved["card_stat"], tip["stat_line"])
        self.assertIn("5 of Tottenham Hotspur's 6 away games", saved["card_stat"])
        self.assertIn("score more", result[0]["text"])
        self.assertIn("Hull City", result[2]["text"])
        self.assertEqual([r["bar"]["type"] for r in result], ["split", "target", "record"])
        for i in range(3):
            self.assertEqual(len({statpack.stats_brief(self.pack, mid)[i]["text"]
                                  for mid in range(3)}), 3)

    def test_no_padding_or_duplicate_record(self):
        self.assertFalse(statpack.stats_brief(None, 1))
        self.assertFalse(statpack.stats_brief(dict(self.pack, away_matches=4), 1))
        tip = dict(market="1x2", stat_line="Home record")
        self.assertNotIn("record", [r["bar"]["type"] for r in statpack.stats_brief(self.pack, 1, tip)])
        self.pack["sections"] = self.pack["sections"][:1]
        self.assertFalse(statpack.stats_brief(self.pack, 1))
