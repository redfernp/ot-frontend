"""Eligibility shared by club and international main bets."""
CORE_MARKETS = frozenset({"1x2", "double_chance", "goals", "btts"})
MIN_MAIN_ODDS = 1.50
MAX_ODDS = 15.0


def eligible(market, price):
    return market in CORE_MARKETS and MIN_MAIN_ODDS <= price <= MAX_ODDS
