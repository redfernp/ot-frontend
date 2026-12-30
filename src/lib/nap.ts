// How the Top Rated NAP is chosen. PRIVATE: never explain the rule on a page or
// in an email (public copy just calls it our NAP).
//
// Paul, 30 Dec 2026: the NAP must be a horse whose forecast price is bigger than
// our own price. Among those, we take the best chance on our rating and the
// market put together. Tested on 401 days (1 Nov 2025 to 11 Dec 2026): 174
// winners (43%), against 156 when choosing on our price alone, with a longest
// losing run of 7 instead of 14. Before that date the NAP was simply our
// shortest price, and older days keep it so past results never change.
export const NAP_RULE_FROM = "2026-12-30";

export type NapRunner = { horse: string; tissue: number | null; chance: number | null; finish: string | null };
export type NapRace<R extends NapRunner> = { date: string; cards: R[] };

/** `forecastOf` gives the true forecast price (decimal), or null when it isn't in yet. */
export function chooseNap<R extends NapRunner, T extends NapRace<R>>(
  races: T[], forecastOf: (race: T, runner: R) => number | null,
): { race: T; runner: R } | null {
  type Entry = { race: T; runner: R; ours: number; forecast: number | null; market: number };
  const all: Entry[] = [];
  for (const race of races) {
    if (race.cards.length && race.cards.every((r) => r.finish === "Void")) continue;
    const running = race.cards.filter((r) => r.finish !== "NR");
    const book = running.reduce((sum, r) => { const f = forecastOf(race, r); return sum + (f ? 1 / f : 0); }, 0);
    for (const runner of running) {
      const ours = runner.tissue ? 100 / runner.tissue : runner.chance ?? 0;
      if (!ours) continue;
      const forecast = forecastOf(race, runner);
      all.push({ race, runner, ours, forecast, market: forecast && book ? 100 / forecast / book : 0 });
    }
  }
  const best = (list: Entry[], score: (e: Entry) => number) =>
    list.reduce<Entry | null>((top, e) => (!top || score(e) > score(top) ? e : top), null);
  const out = (e: Entry | null) => (e ? { race: e.race, runner: e.runner } : null);

  if (!all.length) return null;
  if (all[0].race.date < NAP_RULE_FROM) return out(best(all, (e) => e.ours));
  // The day-before sheet has no forecast prices: no NAP until they are in, so
  // readers never see one that changes in the morning.
  const priced = all.filter((e) => e.forecast);
  if (priced.length * 2 < all.length) return null;
  const bigger = priced.filter((e) => e.forecast! > 100 / e.ours);
  if (bigger.length) return out(best(bigger, (e) => e.ours + e.market));
  return out(best(priced, (e) => -Math.abs(e.forecast! - 100 / e.ours))); // none bigger: the closest
}
