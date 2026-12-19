// The one tip shown with the Betfred welcome offer on the newsletter
// thank-you page and the /betfred-offer/ bridge page.
//
// The welcome offer only counts a first bet at Evens (2.0) or bigger, so the
// pick must be priced at 2.0+. Order of preference, among matches kicking off
// in the next three days:
//   1. a main bet at 2.0+ in a tier 1 league (rare: main bets are mostly odds-on)
//   2. the bet builder from an English Premier League match
//   3. the bet builder from any other tier 1 league match
// Within each step, the one we rate most likely to win. Bet builders also fit
// the £20 in Bet Builder Free Bets that come with the offer.
// If nothing qualifies, the pages show the offer without a tip.
import { statPackFixtures, matchSlug, kickoffLabel, type Fixture, type EngineTip } from "@/lib/engineTips";
import { fullName } from "@/lib/footballTree";

export const MIN_PRICE = 2.0;
const WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const EPL = "England Premier League";

export type BetfredPick = {
  kind: "single" | "builder";
  match: string;
  competition: string;
  kickoff: string;
  /** The bet as readers see it, e.g. "Arsenal to win" or the builder legs joined with "+". */
  selection: string;
  legs: string[];
  price: string;
  reason: string | null;
  href: string;
};

function displayPrice(fx: Fixture, tip: EngineTip): number {
  return fx.pricing || tip.price_source === "model_fair" ? tip.price : 1 / tip.model_prob;
}

type Candidate = { fx: Fixture; tip: EngineTip; price: number; rank: number };

export function betfredPick(now = Date.now()): BetfredPick | null {
  let best: Candidate | null = null;
  for (const fx of statPackFixtures()) {
    const start = fx.kickoff_unix * 1000;
    if (start <= now || start > now + WINDOW_MS || fx.tier !== 1) continue;
    for (const tip of fx.tips) {
      const rank = tip.role === "main" ? 1
        : tip.role === "builder" ? (fx.competition === EPL ? 2 : 3)
        : 0;
      if (!rank) continue;
      const price = displayPrice(fx, tip);
      if (!(price >= MIN_PRICE)) continue;
      if (!best || rank < best.rank || (rank === best.rank && tip.model_prob > best.tip.model_prob)) {
        best = { fx, tip, price, rank };
      }
    }
  }
  if (!best) return null;
  const { fx, tip, price } = best;
  const builder = tip.role === "builder";
  const legs = builder ? (tip.leg_detail ?? []).map((l) => l.label) : [];
  return {
    kind: builder ? "builder" : "single",
    match: `${fx.home} v ${fx.away}`,
    competition: fullName(fx),
    kickoff: kickoffLabel(fx.kickoff),
    selection: tip.evidence,
    legs,
    price: price.toFixed(2),
    reason: tip.stat_line ?? fx.intro_stat ?? null,
    href: `/${matchSlug(fx)}/`,
  };
}
