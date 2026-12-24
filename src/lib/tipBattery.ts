// Finds the priced game behind a published tip and rates it (see battery.ts),
// and reads our own correct score tips from the same games.
import pairs from "../../engine/data/football-pairs.json" with { type: "json" };
import { rateBet, rateBuilder, type Rating } from "./battery";
import type { BestTip } from "./bestTips";
import { matchSlug, statPackFixtures, type Fixture } from "./engineTips";
import { londonDateKey } from "./footballHub";
import { matchTier } from "./footballTiers";
import { fullName } from "./footballTree";

// From this day tips carry a battery and correct scores come from our model.
export const BATTERY_FROM = "2026-12-24";

let index: Map<string, Fixture> | undefined;
let byId: Map<number, Fixture> | undefined;
function games() {
  const all = statPackFixtures();
  if (!index || !byId || import.meta.env.DEV) {
    index = new Map(all.map(fx => [`/${matchSlug(fx)}/`, fx]));
    byId = new Map(all.map(fx => [fx.match_id, fx]));
  }
  return { all, index, byId };
}

/** The day in a tip link, "2026-12-24". */
export function linkDay(href?: string | null) {
  const d = href?.match(/-(\d{2})-(\d{2})-(\d{4})(?=[-/]|$)/);
  return d ? `${d[3]}-${d[2]}-${d[1]}` : null;
}

export function rateLink(href: string | null | undefined, fixture: string, tip: string): Rating | null {
  if (!href) return null;
  const { all, index } = games();
  const path = href.replace(/^https?:\/\/[^/]+/, "").replace(/\/*$/, "/");
  const game = index.get((pairs as Record<string, string>)[path] ?? path);
  return game ? rateBet(tip, fixture, game, all) : null;
}

/** For bets made by our own engine: bankers, builders and the match page markets. */
export function rateMatch(matchId: number, bet: string, market?: string): Rating | null {
  const { all, byId } = games();
  const game = byId.get(matchId);
  if (!game) return null;
  return market === "builder" ? rateBuilder(game, all) : rateBet(bet, `${game.home} v ${game.away}`, game, all, market);
}

/** Our most likely score in every game we priced for a UK day. */
export function scoreTips(day: string): BestTip[] {
  return games().all.filter(fx => fx.top_scores.length && londonDateKey(new Date(fx.kickoff)) === day).flatMap(fx => {
    const tip = fx.top_scores.reduce((a, b) => (b.p > a.p ? b : a)).score;
    const rating = rateMatch(fx.match_id, tip);
    return rating ? [{
      fixture: `${fx.home} v ${fx.away}`, competition: fullName(fx), tip, statsBacked: false, odds: null,
      rating, order: rating.strength, href: `/${matchSlug(fx)}/`, kickoff: fx.kickoff, koLabel: "", tier: matchTier(fx),
    }] : [];
  });
}
