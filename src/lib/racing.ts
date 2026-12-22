// Horse racing cards from Tissue Hub (hub.oddstips.co.uk), read at build time.
// Only the public OddsTips feed is used, so nothing internal (race check, market
// rank, BSP, P/L, the Dark Horses rule) can reach the page. The feed's `value`
// flag is deliberately never shown: "value" is a banned word on OddsTips pages.
//
// Source footprints are removed before anything is drawn (Paul, 20 Dec 2026):
// - no race names (copyright): a race is shown as time and course only;
// - no "(AW)" on course names: the race type line already says All-weather;
// - forecast SPs are nudged: about two in five move one tick up or down the
//   official fractional ladder. The nudge is seeded by race and horse, so every
//   rebuild shows the same price.
//
// Set TISSUE_API_URL to point a local build at a local Hub (wrangler dev).

export type Runner = {
  rank: number;
  cloth: string | null;
  horse: string;
  jockey: string | null;
  trainer: string | null;
  power: { form: number | null; connections: number | null; conditions: number | null };
  chance: number | null;
  tissue: number | null;
  tissueFrac: string | null;
  forecast: number | null;
  forecastFrac: string | null;
  finish: string | null;
};

export type Race = {
  race_id: string;
  date: string;
  time: string;
  course: string;
  course_id: string;
  class: string | null;
  going: string | null;
  type: string | null;
  handicap: boolean;
  ew_places: number | null;
  settled: boolean;
  cards: Runner[];
};

export type Record3 = { selections: number; won: number; placed: number };

const API = String(
  (import.meta.env.TISSUE_API_URL as string | undefined) || process.env.TISSUE_API_URL || "https://hub.oddstips.co.uk",
).replace(/\/+$/, "");

const cache = new Map<string, Promise<unknown>>();

// A Hub outage must not take the whole site build down: log it and draw the
// page without cards (the next hourly build fills them in).
function getJson<T>(path: string, fallback: T): Promise<T> {
  if (!cache.has(path)) {
    cache.set(path, (async () => {
      try {
        const res = await fetch(API + path, { headers: { "User-Agent": "ot-frontend build" } });
        if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
        return await res.json();
      } catch (e) {
        console.warn(`[racing] ${API}${path} failed: ${(e as Error).message}`);
        return fallback;
      }
    })());
  }
  return cache.get(path) as Promise<T>;
}

// ---------- footprint removal ----------

/** Official UK fractional odds ladder, shortest to longest. */
export const LADDER = [
  "1/10", "1/9", "1/8", "2/15", "1/7", "1/6", "2/11", "1/5", "2/9", "1/4", "2/7", "3/10", "1/3", "4/11", "2/5", "4/9",
  "1/2", "8/15", "4/7", "8/13", "4/6", "8/11", "4/5", "5/6", "10/11", "Evens", "21/20", "11/10", "6/5", "5/4", "11/8",
  "6/4", "13/8", "7/4", "15/8", "2/1", "9/4", "5/2", "11/4", "3/1", "10/3", "7/2", "4/1", "9/2", "5/1", "11/2", "6/1",
  "13/2", "7/1", "15/2", "8/1", "17/2", "9/1", "10/1", "11/1", "12/1", "14/1", "16/1", "18/1", "20/1", "22/1", "25/1",
  "28/1", "33/1", "40/1", "50/1", "66/1", "80/1", "100/1", "125/1", "150/1", "200/1", "250/1", "300/1", "500/1",
];
export const fracValue = (f: string) => {
  if (/^ev/i.test(f)) return 1;
  const [n, d] = f.split("/").map(Number);
  return d ? n / d : NaN;
};
const LADDER_VALUES = LADDER.map(fracValue);

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Move about two in five forecast prices one tick up or down the ladder, the same way on every build. */
function nudgeForecast(raceId: string, r: Runner): Runner {
  if (!r.forecastFrac) return r;
  const v = fracValue(r.forecastFrac);
  if (!Number.isFinite(v)) return r;
  let i = 0;
  for (let k = 1; k < LADDER_VALUES.length; k++) {
    if (Math.abs(LADDER_VALUES[k] - v) < Math.abs(LADDER_VALUES[i] - v)) i = k;
  }
  const roll = hash(`${raceId}|${r.horse}`) % 5;
  const step = roll === 0 ? -1 : roll === 1 ? 1 : 0;
  const j = Math.min(Math.max(i + step, 0), LADDER.length - 1);
  const frac = LADDER[j];
  return { ...r, forecastFrac: frac, forecast: Math.round((LADDER_VALUES[j] + 1) * 100) / 100 };
}

/** Course name without the "(AW)" surface tag. */
export const courseName = (name: string) => name.replace(/\s*\((AW|aw)\)\s*$/, "");

/** Strip everything that points at where the data comes from. */
function clean(raw: Race & { race?: unknown }): Race {
  const { race: _name, ...rest } = raw; // race names are never used (copyright)
  return {
    ...rest,
    course: courseName(raw.course),
    cards: raw.cards.map((r) => nudgeForecast(raw.race_id, r)),
  };
}

// ---------- feeds ----------

export const ukToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());

export const sortRaces = (races: Race[]) =>
  [...races].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.course < b.course ? -1 : 1));

export async function racesOn(date: string): Promise<Race[]> {
  const d = await getJson<{ races: Race[] }>(`/v1/oddstips/cards/${date}`, { races: [] });
  return sortRaces((d.races ?? []).map(clean));
}

export async function racingDays(): Promise<Array<{ date: string; races: number; settled: number }>> {
  const d = await getJson<{ days: Array<{ date: string; races: number; settled: number }> }>("/v1/days", { days: [] });
  return d.days ?? [];
}

/** The day the page shows: today if it has cards, otherwise the latest day published. */
export async function featuredDay() {
  const today = ukToday();
  const todays = await racesOn(today);
  if (todays.length) return { date: today, races: todays, isToday: true };
  const days = await racingDays();
  const latest = days.find((d) => d.date < today);
  if (!latest) return { date: today, races: [] as Race[], isToday: true };
  return { date: latest.date, races: await racesOn(latest.date), isToday: false };
}

/** Tomorrow's date in the UK. */
export const ukTomorrow = () => {
  const d = new Date(`${ukToday()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** Tomorrow's cards, if they have been uploaded yet (usually the evening before). */
export async function tomorrowDay() {
  const date = ukTomorrow();
  return { date, races: await racesOn(date) };
}

/** Top Rated NAP: the runner with our shortest tissue price across these races,
 *  i.e. the highest win chance we give any horse that day. Void races and
 *  non-runners are left out. */
export function topRatedNap(races: Race[]): { race: Race; runner: Runner } | null {
  let best: { race: Race; runner: Runner } | null = null;
  const chanceOf = (r: Runner) => (r.tissue ? 100 / r.tissue : r.chance ?? 0);
  for (const race of races) {
    if (isVoid(race)) continue;
    for (const runner of race.cards) {
      if (runner.finish === "NR" || (!runner.tissue && runner.chance == null)) continue;
      if (!best || chanceOf(runner) > chanceOf(best.runner)) best = { race, runner };
    }
  }
  return best;
}

/** The last `count` settled days before `date`, newest first, with their races. */
export async function recentResults(before: string, count = 7) {
  const days = (await racingDays()).filter((d) => d.date < before && d.settled > 0).slice(0, count);
  return Promise.all(days.map(async (d) => ({ date: d.date, races: await racesOn(d.date) })));
}

// ---------- helpers ----------

const PLACED = (finish: string | null, ew: number | null) => {
  const n = Number(finish);
  return Number.isInteger(n) && n >= 1 && n <= Math.max(ew ?? 3, 1);
};

export const isVoid = (r: Race) => r.cards.length > 0 && r.cards.every((x) => x.finish === "Void");

/** "x selections, x won, x placed" for the top rated in these races (void races left out). */
export function topRatedRecord(races: Race[]): Record3 {
  let selections = 0, won = 0, placed = 0;
  for (const r of races) {
    if (!r.settled || isVoid(r)) continue;
    const top = r.cards.find((x) => x.rank === 1);
    if (!top || !top.finish) continue;
    selections++;
    if (top.finish === "1") won++;
    if (PLACED(top.finish, r.ew_places)) placed++;
  }
  return { selections, won, placed };
}

export const topRated = (r: Race) => r.cards.find((x) => x.rank === 1) ?? r.cards[0];

export const GOING: Record<string, string> = {
  F: "Firm", GF: "Good to Firm", G: "Good", GS: "Good to Soft", S: "Soft", HY: "Heavy", Y: "Yielding",
  YS: "Yielding to Soft", SD: "Standard", ST: "Standard", SS: "Standard to Slow", SL: "Slow", FT: "Fast",
};
export const RACE_TYPE: Record<string, string> = {
  FLT: "Flat", AWF: "All-weather", HDL: "Hurdle", CHS: "Chase", NHF: "Bumper",
};

export const longDate = (iso: string) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });

export const raceAnchor = (r: Race) => `race-${r.course_id}-${r.time.replace(":", "")}`;
export const dec = (v: number | null) => (v == null ? "" : Number(v).toFixed(2));
