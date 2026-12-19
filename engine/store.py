"""Tip ledger on disk.

One JSON file per publication day under data/tips/YYYY-MM-DD.json. Day files
keep git diffs small and make a day easy to inspect or reissue by hand. A tip is
written once as pending and updated in place when it settles, so the file is the
single record of what we said and what happened.
"""
import json
import os
import datetime

HERE = os.path.dirname(os.path.abspath(__file__))
TIPS_DIR = os.path.join(HERE, "data", "tips")
RECORD_PATH = os.path.join(HERE, "data", "record.json")

PENDING = "pending"


def _day_path(day):
    return os.path.join(TIPS_DIR, "%s.json" % day)


def day_files():
    if not os.path.isdir(TIPS_DIR):
        return []
    return sorted(
        os.path.join(TIPS_DIR, f) for f in os.listdir(TIPS_DIR) if f.endswith(".json")
    )


def load_day(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def save_day(path, doc):
    """Atomic write, so an interrupted run cannot leave a half-written ledger."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    os.replace(tmp, path)


def retained_previews(path, fixtures, now, only_season=None):
    """A later pricing run must not remove a played or permanently linked page."""
    if not os.path.exists(path):
        return []
    index = os.path.join(os.path.dirname(path), "..", "paired-match-ids.json")
    paired = set(load_day(index)) if os.path.exists(index) else set()
    refreshed = {fx["match_id"] for fx in fixtures if fx.get("stat_pack")}
    return [
        fx for fx in load_day(path)["fixtures"]
        if fx.get("stat_pack") and fx["match_id"] not in refreshed
        and (fx["match_id"] in paired or fx["kickoff_unix"] <= now.timestamp()
             or (only_season and str(fx.get("season_id")) != str(only_season)))
    ]


def add_tips(day, tips):
    """Append tips to a day, skipping ids already present. Returns how many added."""
    path = _day_path(day)
    doc = load_day(path) if os.path.exists(path) else {"date": day, "tips": []}
    have = {t["id"] for t in doc["tips"]}
    added = [t for t in tips if t["id"] not in have]
    doc["tips"].extend(added)
    save_day(path, doc)
    return len(added)


def all_tips():
    for path in day_files():
        doc = load_day(path)
        for tip in doc["tips"]:
            yield path, doc, tip


def make_tip(match, market, selection, price, line=None, model_prob=None,
             evidence=None, tier=None, competition=None, published_at=None):
    """Build a pending tip record. `match` is a FootyStats match or fixture row."""
    key = market if line is None else "%s_%s" % (market, str(line).replace(".", "p"))
    ko = datetime.datetime.fromtimestamp(match["date_unix"], datetime.UTC)
    return {
        "id": "t_%s_%s_%s" % (match["id"], key, selection),
        "published_at": published_at or datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
        "match_id": match["id"],
        "season_id": match.get("competition_id"),
        "competition": competition,
        "tier": tier,
        "home": match.get("home_name"),
        "away": match.get("away_name"),
        "kickoff": ko.isoformat(timespec="seconds"),
        "kickoff_unix": match["date_unix"],
        "market": market,
        "selection": selection,
        "line": line,
        "price": price,
        "model_prob": model_prob,
        "edge": (round(model_prob - 1.0 / float(price), 4)
                 if model_prob and price else None),
        "evidence": evidence,
        "status": PENDING,
        "result": None,
        "settled_at": None,
        "profit": None,
        "note": None,
    }
