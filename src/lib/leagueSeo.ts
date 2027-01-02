// League page SEO text, kept in the repo (src/league-seo/<category-slug>.md)
// so it is versioned, reviewed in a PR and previewed locally before it goes live.
//
// One file per league page. Everything before the first "## " heading is the top
// text (under the H1, keep it short so the tips stay above the fold); the rest is
// the bottom guide (under the tips). Figures are written as tokens, e.g.
// {{btts_pct}}, and filled at build time from engine/data/league-calendar.json,
// which the engine refreshes four times a day. If a token has no value the file
// is skipped for that build (with a warning) rather than printing a gap.
import calendarFile from "../../engine/data/league-calendar.json";
import registry from "../../engine/data/leagues.json";

type MdModule = { compiledContent: () => string | Promise<string>; frontmatter: Record<string, unknown> };
const files = import.meta.glob<MdModule>("../league-seo/*.md", { eager: true });

type Figures = {
  matches_played: number;
  goals_per_game: number | null;
  btts_pct: number | null;
  over15_pct: number | null;
  over25_pct: number | null;
  home_win_pct: number | null;
  draw_pct: number | null;
  away_win_pct: number | null;
};

export type LeagueCalendar = {
  last_season?: (Figures & { season: string }) | null;
  // Set for national-team and continental competitions only.
  season?: string;
  finished?: boolean;
  tipped?: boolean;
  clubs: number;
  matches_total: number;
  matches_played: number;
  season_start: string | null;
  season_end: string | null;
  next_kickoff: string | null;
  next_match: string | null;
  goals_per_game: number | null;
  btts_pct: number | null;
  over15_pct: number | null;
  over25_pct: number | null;
  home_win_pct: number | null;
  draw_pct: number | null;
  away_win_pct: number | null;
};

const calendars = (calendarFile as { updated: string | null; leagues: Record<string, LeagueCalendar> }).leagues;

function leagueFor(categoryId: number, slug?: string) {
  // One page can hold several editions (World Cup 2018, 2022, 2026): take the one with figures.
  const found = registry.leagues.filter(l => (l.category_ids as number[] | undefined)?.includes(categoryId)
    || (slug && l.category_uri?.endsWith(`/${slug}/`)));
  return found.find(l => calendars[l.name]) ?? found[0];
}

export function leagueCalendar(categoryId: number, slug?: string): LeagueCalendar | null {
  const league = leagueFor(categoryId, slug);
  return (league && calendars[league.name]) || null;
}

const longDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long", year: "numeric",
});
const shortDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London", day: "numeric", month: "long", year: "numeric",
});

/** "Saturday 26 December 2026" for a future kickoff, else null. */
export function nextFixtureDate(cal: LeagueCalendar | null, now = new Date()) {
  if (!cal?.next_kickoff) return null;
  const when = new Date(cal.next_kickoff);
  // en-GB puts a comma after the weekday; house style has none.
  return when > now ? longDate.format(when).replace(",", "") : null;
}

function pct(v: number | null) {
  return v == null ? null : `${Math.round(v)}%`;
}

// Below this many results the new season's figures say nothing yet, so a text
// written with {{stats_season}} quotes last season's figures under their own label.
const MIN_RESULTS = 20;

function tokens(categoryId: number, slug: string, namesStatsSeason: boolean) {
  const league = leagueFor(categoryId, slug);
  const cal = league ? calendars[league.name] : null;
  if (!league || !cal) return null;
  const year = String(league.current_season_year ?? "");
  const season = cal.season ?? (year.length === 8 ? `${year.slice(0, 4)}/${year.slice(6)}` : year);
  // A finished short tournament keeps its own figures, however few games it had.
  const last = namesStatsSeason && !cal.finished && cal.matches_played < MIN_RESULTS ? cal.last_season : null;
  const fig: Figures = last ?? cal;
  return {
    season,
    stats_season: last?.season ?? season,
    clubs: String(cal.clubs),
    matches_total: String(cal.matches_total),
    matches_played: String(cal.matches_played),
    matches_left: String(Math.max(0, cal.matches_total - cal.matches_played)),
    goals_per_game: fig.goals_per_game == null ? null : fig.goals_per_game.toFixed(2),
    btts_pct: pct(fig.btts_pct),
    over15_pct: pct(fig.over15_pct),
    over25_pct: pct(fig.over25_pct),
    home_win_pct: pct(fig.home_win_pct),
    draw_pct: pct(fig.draw_pct),
    away_win_pct: pct(fig.away_win_pct),
    season_start: cal.season_start ? shortDate.format(new Date(cal.season_start)) : null,
    season_end: cal.season_end ? shortDate.format(new Date(cal.season_end)) : null,
    as_of: (calendarFile as { updated: string | null }).updated
      ? shortDate.format(new Date((calendarFile as { updated: string }).updated)) : null,
  } as Record<string, string | null>;
}

export type LeagueSeoText = { top: string; bottom: string };

export async function leagueSeoText(slug: string | undefined, categoryId: number): Promise<LeagueSeoText | null> {
  if (!slug) return null;
  const file = files[`../league-seo/${slug}.md`];
  if (!file) return null;
  let html = await file.compiledContent();
  const values = tokens(categoryId, slug, /\{\{\s*stats_season\s*\}\}/.test(html));
  const missing: string[] = [];
  html = html.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => {
    const value = values?.[key];
    if (value == null) { missing.push(key); return ""; }
    return value;
  });
  if (missing.length) {
    console.warn(`[league-seo] ${slug}: no value for ${[...new Set(missing)].join(", ")}; text skipped this build.`);
    return null;
  }
  const split = html.search(/<h2[\s>]/);
  return split < 0 ? { top: html.trim(), bottom: "" } : { top: html.slice(0, split).trim(), bottom: html.slice(split).trim() };
}
