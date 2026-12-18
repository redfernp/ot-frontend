"""Private ledger snapshots. A settled feed quote is a proxy for the close."""
import datetime
import math

from market_anchor import consensus
import extra_markets


def decimal(raw):
    try:
        price = float(raw)
    except (TypeError, ValueError):
        return None
    return price if math.isfinite(price) and price > 1 else None


def group(market, selection, line):
    if market == "1x2":
        return "FT Result", ("Home", "Draw", "Away"), selection.title()
    if market == "goals":
        return "Goals Over/Under", (f"Over {line}", f"Under {line}"), f"{selection.title()} {line}"
    if market == "btts":
        return "Both Teams To Score", ("Yes", "No"), selection.title()
    return extra_markets.comparison(market, selection, line)


def snapshot(tip, odds, price, timestamp):
    market, sel, line = tip["market"], tip["selection"], tip.get("line")
    result = {"observed_at": timestamp, "quote": decimal(price), "books": 0}
    odds = odds if isinstance(odds, dict) else {}
    spec = group(market, sel, line)
    if spec:
        name, labels, key = spec
        quotes = odds.get(name)
        probs, count = consensus(quotes, labels)
        if count:
            result.update(books=count, fair_price=1 / float(probs[labels.index(key)]))
    if market == "bet_builder":
        # No joint quote in the feed. Keep the inputs, never multiply legs.
        result["quote"] = None
        for name, keys in (("FT Result", ("Home", "Draw", "Away")),
                           ("Goals Over/Under", ("Under 2.5", "Over 2.5"))):
            p, n = consensus(odds.get(name), keys)
            if n:
                result[name] = dict(books=n, probabilities=p.tolist())
    return result


def publish(tip, odds, field, observed_at):
    opening = snapshot(tip, odds, tip["price"], observed_at)
    tip["line_history"] = {"field": field, "publication": opening}


def settle(tip, match):
    history = tip.get("line_history")
    if not history or "settlement" in history:
        return
    now = datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds")
    opening = history["publication"]
    closing = snapshot(tip, match.get("odds_comparison"), match.get(history["field"]), now)
    history["settlement"] = closing
    # Positive means the decimal price shortened. Compare like with like only.
    for field in ("quote", "fair_price"):
        if opening.get(field) and closing.get(field):
            history[field + "_clv_pct"] = round(100 * (opening[field] / closing[field] - 1), 6)


def page_tip(tip, probability=None):
    public = {k: v for k, v in tip.items() if k not in ("line_history", "edge")}
    if probability is not None:
        public["price"] = round(1 / probability, 2)
    return public
