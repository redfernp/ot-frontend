// Today's BTTS, goals and match result tips and the accas, read from the games
// our own engine priced. These lists used to come from WordPress, which stopped
// getting football tips on 20 December 2026.
import type { Acca, AccaLeg } from "./accaTips";
import { rateAcca } from "./battery";
import { pickBest, type BestTip } from "./bestTips";
import { matchSlug, statPackFixtures, type Fixture } from "./engineTips";
import { londonDateKey } from "./footballHub";
import { matchRegion, matchTier } from "./footballTiers";
import { fullName } from "./footballTree";
import { rateMatch } from "./tipBattery";

// The lists went live here. Earlier games were never on these pages, so they
// must not turn up in today's list or in "Previous tips".
export const FEED_FROM = "2026-12-28T19:00:00Z";
export const FEED_DAY = FEED_FROM.slice(0, 10);

// A tip is more likely than not, at least three bars for its bet type, and at
// a price worth taking.
const MIN_CHANCE = 0.5;
const MIN_STRENGTH = 40;
const MIN_ODDS = 1.2;

type FeedMarket = "1x2" | "btts" | "o25" | "o15";
const BETS: Record<FeedMarket, { group: string; selection?: string; tip?: string }> = {
  "1x2": { group: "Match result" },
  btts: { group: "Both teams to score", selection: "Yes", tip: "Both teams to score" },
  o25: { group: "Total goals", selection: "Over 2.5 goals" },
  o15: { group: "Total goals", selection: "Over 1.5 goals" },
};
export const isFeedMarket = (market: string): market is FeedMarket => Object.hasOwn(BETS, market);

const gamesOn = (day: string) => statPackFixtures().filter(fx =>
  Date.parse(fx.kickoff) >= Date.parse(FEED_FROM) && londonDateKey(new Date(fx.kickoff)) === day);

function tipFor(fx: Fixture, market: FeedMarket): BestTip | null {
  const { group, selection, tip } = BETS[market];
  const row = fx.probabilities.filter(p => p.group === group && (!selection || p.selection === selection))
    .sort((a, b) => b.prob - a.prob)[0];
  if (!row || row.prob < MIN_CHANCE || !row.book_price || row.book_price < MIN_ODDS) return null;
  const pick = tip ?? row.selection;
  const rating = rateMatch(fx.match_id, pick);
  if (!rating || rating.strength < MIN_STRENGTH) return null;
  return {
    fixture: `${fx.home} v ${fx.away}`, competition: fullName(fx), tip: pick, statsBacked: false, odds: row.book_price,
    rating, order: rating.strength, href: `/${matchSlug(fx)}/`, kickoff: fx.kickoff, koLabel: "", tier: matchTier(fx),
  };
}

/** Every tip strong enough to publish in one market for a UK day, unranked. */
export function feedTips(market: FeedMarket, day: string): BestTip[] {
  return gamesOn(day).flatMap(fx => tipFor(fx, market) ?? []);
}

const MIN_LEGS = 3;
const MAX_LEGS = 4;
const ACCAS = [
  { name: "Acca of the Day", region: null },
  { name: "UK & Ireland Acca", region: "uk" },
  { name: "European Acca", region: "europe" },
] as const;

/** Match result accas for a UK day. No game is used twice. */
export function feedAccas(day: string): { accas: Acca[]; missing: string[] } {
  let pool = gamesOn(day).flatMap(fx => {
    const tip = tipFor(fx, "1x2");
    return tip ? [{ ...tip, region: matchRegion(fx) }] : [];
  });
  const accas: Acca[] = [];
  const missing: string[] = [];
  for (const { name, region } of ACCAS) {
    const best = pickBest(pool.filter(t => !region || t.region === region), MAX_LEGS);
    if (best.length < MIN_LEGS) {
      missing.push(name);
      continue;
    }
    const used = new Set(best.map(t => t.href));
    pool = pool.filter(t => !used.has(t.href));
    const legs: AccaLeg[] = best.sort((a, b) => a.kickoff.localeCompare(b.kickoff)).map(t => ({
      fixture: t.fixture, competition: t.competition, koLabel: "", kickoff: t.kickoff, pick: t.tip,
      odds: t.odds, rating: t.rating, href: t.href, tier: t.tier,
    }));
    accas.push({ name, legs, odds: legs.reduce((total, l) => total * l.odds!, 1), rating: rateAcca(legs.map(l => l.rating)) });
  }
  return { accas, missing };
}

/** "Monday 28 December 2026" */
export const dayLabel = (day: string) => new Intl.DateTimeFormat("en-GB", {
  weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
}).format(new Date(`${day}T12:00:00Z`)).replace(",", "");
