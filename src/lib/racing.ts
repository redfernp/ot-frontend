// Horse racing cards from Tissue Hub (hub.oddstips.co.uk), read at build time.
// Only the public OddsTips feed is used, so nothing internal (race check, market
// rank, BSP, P/L, the Dark Horses rule) can reach the page. The feed's `value`
// flag is deliberately never shown: "value" is a banned word on OddsTips pages.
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
  race: string | null;
  class: string | null;
  going: string | null;
  type: string | null;
  handicap: boolean;
  ew_places: number | null;
  settled: boolean;
  cards: Runner[];
};

export type Course = { course_id: string; course: string; races: number; first: string; last: string };
export type Record3 = { selections: number; won: number; placed: number };

const API = String(
  (import.meta.env.TISSUE_API_URL as string | undefined) || process.env.TISSUE_API_URL || "https://hub.oddstips.co.uk",
).replace(/\/+$/, "");

const cache = new Map<string, Promise<unknown>>();

// A Hub outage must not take the whole site build down: log it and draw the
// pages without cards (the next hourly build fills them in).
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

export const ukToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());

export const sortRaces = (races: Race[]) =>
  [...races].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.course < b.course ? -1 : 1));

export async function racesOn(date: string): Promise<Race[]> {
  const d = await getJson<{ races: Race[] }>(`/v1/oddstips/cards/${date}`, { races: [] });
  return sortRaces(d.races ?? []);
}

export async function racingDays(): Promise<Array<{ date: string; races: number; settled: number }>> {
  const d = await getJson<{ days: Array<{ date: string; races: number; settled: number }> }>("/v1/days", { days: [] });
  return d.days ?? [];
}

export async function racingCourses(): Promise<Course[]> {
  const d = await getJson<{ courses: Course[] }>("/v1/courses", { courses: [] });
  return (d.courses ?? []).filter((c) => c.course_id && c.course_id !== "None");
}

export async function courseHistory(courseId: string, from: string, to: string) {
  return getJson<{ races: Race[]; topRatedRecord: Record3 }>(
    `/v1/oddstips/course/${encodeURIComponent(courseId)}?from=${from}&to=${to}`,
    { races: [], topRatedRecord: { selections: 0, won: 0, placed: 0 } },
  );
}

/** The day the main page shows: today if it has cards, otherwise the latest day published. */
export async function featuredDay() {
  const today = ukToday();
  const todays = await racesOn(today);
  if (todays.length) return { date: today, races: todays, isToday: true };
  const days = await racingDays();
  const latest = days.find((d) => d.date < today);
  if (!latest) return { date: today, races: [] as Race[], isToday: true };
  return { date: latest.date, races: await racesOn(latest.date), isToday: false };
}

/** The most recent settled day before `date`, with its races. */
export async function lastResults(before: string) {
  const days = await racingDays();
  const day = days.find((d) => d.date < before && d.settled > 0);
  if (!day) return null;
  return { date: day.date, races: await racesOn(day.date) };
}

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
export const shortDate = (iso: string) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const raceAnchor = (r: Race) => `race-${r.course_id}-${r.time.replace(":", "")}`;
export const coursePath = (courseId: string) => `/horse-racing-tips/${courseId}/`;
export const dec = (v: number | null) => (v == null ? "" : Number(v).toFixed(2));

/** Course name without the "(AW)" surface tag, for headings like "Lingfield Tips". */
export const courseName = (name: string) => name.replace(/\s*\((AW|aw)\)\s*$/, "");
