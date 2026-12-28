// The football tips pages, in display order.
export const STRONG_TIP_PAGES = [
  { market: "1x2", href: "/football-1x2-tips/", label: "Match Result", blurb: "The strongest 1X2 bets our model can find today." },
  { market: "acca", href: "/football-acca-tips/", label: "Acca of the Day", blurb: "Our strongest selections combined into one acca." },
  { market: "btts", href: "/football-btts-tips/", label: "BTTS Tips", blurb: "Matches where both sides should find the net." },
  { market: "o25", href: "/football-over-2-5-goals-tips/", label: "Over 2.5 Goals", blurb: "Fixtures our model expects to have three goals or more." },
  { market: "o15", href: "/football-over-1-5-goals-tips/", label: "Over 1.5 Goals", blurb: "Games set for at least two goals." },
  { market: "cs", href: "/football-correct-score-tips/", label: "Correct Score Tips", blurb: "The most likely final scores, backed by xG." },
  { market: "builder", href: "/bet-builder-tips/", label: "Bet Builder Tips", blurb: "Same match legs priced together, so correlation is handled properly." },
  { market: "banker", href: "/banker-bet-of-the-day/", label: "Banker Bet of the Day", blurb: "The strongest selections of the day, one per market." },
] as const;

export const BEST_BETS_HUB = "/football/";
