// The racing bet shown with the Betfred welcome offer (thank-you page and the
// /betfred-offer/ bridge page), next to the football pick from betfredPick.ts.
//
// The welcome offer only counts a first bet at evens (2.0) or bigger; a win or
// each way double counts too (Paul, 23 Dec 2026). So:
//   1. the Top Rated NAP on its own, when our price is 6/5 (2.2) or bigger;
//   2. otherwise a win double: the NAP plus the Top Rated horse from another
//      race that we rate most likely to win, among those that take the
//      combined price to 6/4 (2.5) or bigger.
// Both bars sit above evens on purpose: our price is our own estimate and the
// bookmaker's can be shorter, and a first bet under evens loses the offer.
// Prices are our tissue prices, so the page tells readers to check the
// bookmaker's price is evens or bigger before they bet.
//
// The page is static, so it carries today's pick and tomorrow's (when the cards
// are up) and a small script shows whichever is next: today's until its first
// race is off, then tomorrow's.
import {
  racesOn, ukToday, ukTomorrow, napOn, topRated, isVoid, courseName, raceAnchor,
  type Race, type Runner,
} from "@/lib/racing";
import { frac } from "@/lib/dailyEmail";

export const MIN_PRICE = 2.0;   // the offer's own bar
export const SINGLE_MIN = 2.2;  // NAP on its own
export const DOUBLE_MIN = 2.5;  // NAP double, combined

export type RacingLeg = {
  horse: string;
  time: string;
  course: string;
  price: string;   // our price, fractional
  nap: boolean;
  href: string;
};

export type RacingPick = {
  kind: "single" | "double";
  date: string;    // YYYY-MM-DD, UK
  firstOff: string; // HH:MM, UK: the pick is hidden once this race is off
  legs: RacingLeg[];
  price: string;   // combined, fractional
  decimal: number;
  tomorrow: boolean;
};

const runs = (r: Runner) => r.finish !== "NR" && Boolean(r.tissue && r.tissue > 1);

function leg(race: Race, runner: Runner, nap: boolean, tomorrow: boolean): RacingLeg {
  const page = tomorrow ? "/horse-racing-tips/tomorrow/" : "/horse-racing-tips/";
  return {
    horse: runner.horse,
    time: race.time,
    course: courseName(race.course),
    price: runner.tissueFrac || frac(runner.tissue!),
    nap,
    href: `${page}#${raceAnchor(race)}`,
  };
}

export function pickFor(date: string, races: Race[], nap: { race: Race; runner: Runner } | null, tomorrow = false): RacingPick | null {
  if (!nap || !nap.runner.tissue || !runs(nap.runner)) return null;
  const napPrice = nap.runner.tissue;

  if (napPrice >= SINGLE_MIN) {
    const l = leg(nap.race, nap.runner, true, tomorrow);
    return {
      kind: "single", date, firstOff: nap.race.time, tomorrow,
      legs: [l],
      price: l.price, decimal: napPrice,
    };
  }

  // Double: the partner we rate most likely to win (shortest price) that still
  // takes the combined price to DOUBLE_MIN or bigger.
  let partner: { race: Race; runner: Runner } | null = null;
  for (const race of races) {
    if (race.race_id === nap.race.race_id || isVoid(race)) continue;
    const top = topRated(race);
    if (!top || !runs(top)) continue;
    if (napPrice * top.tissue! < DOUBLE_MIN) continue;
    if (!partner || top.tissue! < partner.runner.tissue!) partner = { race, runner: top };
  }
  if (!partner) return null;
  const decimal = napPrice * partner.runner.tissue!;
  const pair = [
    { ...nap, nap: true },
    { ...partner, nap: false },
  ].sort((a, b) => (a.race.time < b.race.time ? -1 : 1));
  return {
    kind: "double", date, tomorrow,
    firstOff: pair[0].race.time,
    legs: pair.map((p) => leg(p.race, p.runner, p.nap, tomorrow)),
    price: frac(decimal), decimal,
  };
}

/** Today's racing pick and tomorrow's, either of which may be missing. */
export async function racingBetfredPicks(): Promise<RacingPick[]> {
  const today = ukToday();
  const tomorrow = ukTomorrow();
  const [a, b] = await Promise.all([racesOn(today), racesOn(tomorrow)]);
  const [napToday, napTomorrow] = await Promise.all([napOn(today, a), napOn(tomorrow, b)]);
  return [pickFor(today, a, napToday), pickFor(tomorrow, b, napTomorrow, true)].filter((p): p is RacingPick => Boolean(p));
}
