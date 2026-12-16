"""Aggregates over the settled ledger.

Everything is level stakes, 1 unit a tip, decimal prices. Pushes and voids count
as neither a win nor a loss and stake nothing, so they are excluded from the
strike rate but reported so the counts reconcile.
"""
import datetime
import json

import store


def _blank():
    return {"tips": 0, "won": 0, "lost": 0, "void": 0, "pending": 0,
            "staked": 0.0, "profit": 0.0}


def _add(bucket, tip):
    bucket["tips"] += 1
    if tip["status"] == store.PENDING:
        bucket["pending"] += 1
        return
    res = tip.get("result")
    if res == "won":
        bucket["won"] += 1
    elif res == "lost":
        bucket["lost"] += 1
    else:
        bucket["void"] += 1
        return
    # Tips with no real price (bet builders) count towards the strike rate but
    # never towards staked or profit, so ROI stays truthful.
    if tip.get("profit") is not None:
        bucket["staked"] += 1.0
        bucket["profit"] += tip["profit"]


def _finish(bucket):
    settled = bucket["won"] + bucket["lost"]
    bucket["settled"] = settled
    bucket["strike_rate"] = round(100.0 * bucket["won"] / settled, 1) if settled else None
    bucket["profit"] = round(bucket["profit"], 2)
    bucket["staked"] = round(bucket["staked"], 2)
    bucket["roi"] = round(100.0 * bucket["profit"] / bucket["staked"], 1) if bucket["staked"] else None
    return bucket


def build():
    overall = _blank()
    by = {"market": {}, "competition": {}, "tier": {}, "role": {}}
    windows = {"last_7": _blank(), "last_30": _blank()}
    now = datetime.datetime.now(datetime.UTC)
    recent = []

    for _, _, tip in store.all_tips():
        _add(overall, tip)
        for dim, field in (("market", "market"), ("competition", "competition"),
                           ("tier", "tier"), ("role", "role")):
            k = str(tip.get(field))
            _add(by[dim].setdefault(k, _blank()), tip)
        ko = datetime.datetime.fromisoformat(tip["kickoff"])
        age = (now - ko).days
        if age <= 7:
            _add(windows["last_7"], tip)
        if age <= 30:
            _add(windows["last_30"], tip)
        if tip["status"] != store.PENDING:
            recent.append(tip)

    recent.sort(key=lambda t: t["kickoff_unix"], reverse=True)
    last50 = _blank()
    for tip in recent[:50]:
        _add(last50, tip)

    doc = {
        "generated_at": now.isoformat(timespec="seconds"),
        "overall": _finish(overall),
        "last_50": _finish(last50),
        "windows": {k: _finish(v) for k, v in windows.items()},
        "by_market": {k: _finish(v) for k, v in sorted(by["market"].items())},
        "by_competition": {k: _finish(v) for k, v in sorted(by["competition"].items())},
        "by_tier": {k: _finish(v) for k, v in sorted(by["tier"].items())},
        # The banker page shows only its own record. Mixing it with the match
        # page bets would report a strike rate the banker list never had.
        "by_role": {k: _finish(v) for k, v in sorted(by["role"].items())},
    }
    store.save_day(store.RECORD_PATH, doc)
    return doc


if __name__ == "__main__":
    print(json.dumps(build()["overall"], indent=1))
