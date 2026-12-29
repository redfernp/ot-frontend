import registry from "../../engine/data/leagues.json" with { type: "json" };
import type { Fixture } from "./engineTips";

type Match = Pick<Fixture, "competition" | "home" | "away">;
type Rule = typeof registry.tierRules[number];
const names = new Map(registry.tierRules.map(rule => [rule.name, rule]));
const categories = new Map(registry.tierRules.flatMap(rule => rule.categories.map(slug => [slug, rule] as const)));
const european = new Set(registry.europeanTeams);

function tier(rule: Rule | undefined, teams: string[]) {
  if (rule?.checkTeams) return teams.some(team => european.has(team.trim().toLowerCase())) ? 1 : 3;
  return rule?.tier ?? 3;
}

function competitionRule(name: string) {
  return names.get(name) ?? names.get("International " + name);
}

// Older published files have the former two-tier labels. Resolve by name
// so they use the same rules as new fixtures without rewriting past picks.
export function matchTier(match: Match) {
  return tier(competitionRule(match.competition), [match.home, match.away]);
}

export function leagueTier(post: {
  categories?: { nodes?: { slug?: string | null; uri?: string | null }[] | null } | null;
  title?: string | null;
}, fixture = post.title?.split(/\s+[-\u2013]\s+\d{2}-/)[0] ?? "") {
  const teams = fixture.split(/\s+v(?:s\.?)?\s+/i);
  let best = 3;
  for (const cat of post.categories?.nodes ?? []) {
    if (cat.uri && !cat.uri.startsWith("/football/")) continue;
    const slug = cat.slug || cat.uri?.split("/").filter(Boolean).pop();
    if (slug) best = Math.min(best, tier(categories.get(slug), teams));
  }
  return best;
}

// The best tier wins, so tier 3 is only used when nothing bigger is on. A tier
// of Infinity never qualifies. Stable on ties, preserving the publisher's ranking.
export function topPick<T>(rows: T[], getTier: (row: T) => number, score: (row: T) => number) {
  let best: T | undefined;
  let bestTier = Infinity;
  for (const row of rows) {
    const t = getTier(row);
    if (t < bestTier || (t === bestTier && best && score(row) > score(best))) {
      best = row;
      bestTier = t;
    }
  }
  return best;
}

function order(name: string) {
  const rule = competitionRule(name);
  return rule ? registry.tierRules.indexOf(rule) : Infinity;
}

// The three filters on the football hub. UEFA competitions between clubs are
// Europe; national teams and the rest of the world are International.
export const REGIONS = [
  { id: "uk", label: "UK & Ireland" },
  { id: "europe", label: "Europe" },
  { id: "international", label: "International" },
] as const;
export type Region = typeof REGIONS[number]["id"];
const home = new Set(["England", "Scotland", "Wales", "Northern Ireland", "Republic of Ireland", "Ireland"]);
const countries = new Map(registry.leagues.map(l => [l.name, l.country]));

export function matchRegion(match: Pick<Fixture, "competition" | "country">): Region {
  const country = countries.get(match.competition) ?? countries.get("International " + match.competition)
    ?? match.country ?? "";
  if (home.has(country)) return "uk";
  return country === "Europe" || european.has(country.toLowerCase()) ? "europe" : "international";
}

// The filters on the 1X2 list (Paul, 29 Dec 2026). Same regions, except that
// national team games in Europe count as Europe and the rest are Rest of World.
export const LIST_REGIONS = [
  { id: "uk", label: "UK & Ireland" },
  { id: "europe", label: "Europe" },
  { id: "world", label: "Rest of World" },
] as const;
export type ListRegion = typeof LIST_REGIONS[number]["id"];
const europeanNational = /UEFA|WC Qualification Europe/;

export function listRegion(match: Pick<Fixture, "competition" | "country">): ListRegion {
  const region = matchRegion(match);
  if (region !== "international") return region;
  return europeanNational.test(match.competition) ? "europe" : "world";
}

/** For a WordPress tip with no priced match: the country in its category address. */
export function postRegion(post: { categories?: { nodes?: { uri?: string | null }[] | null } | null }): ListRegion {
  for (const { uri } of post.categories?.nodes ?? []) {
    const slug = uri?.match(/^\/football\/([^/]+)\//)?.[1]?.replace(/-/g, " ");
    if (!slug) continue;
    const country = registry.leagues.find(l => l.country.toLowerCase() === slug)?.country;
    if (country) return listRegion({ competition: "", country });
  }
  return "world";
}

// One group per day, next kickoff first. Games at the same time follow the
// league priority. todaysMatches keeps the priority order for the top picks.
export function matchDays(fixtures: Fixture[], today: string, dateKey: (date: Date) => string) {
  const rows = fixtures.map(fx => ({ fx, tier: matchTier(fx), day: dateKey(new Date(fx.kickoff)) }))
    .filter(row => row.day >= today)
    .sort((a, b) => a.tier - b.tier || order(a.fx.competition) - order(b.fx.competition)
      || a.fx.kickoff_unix - b.fx.kickoff_unix);
  const days = new Map<string, Fixture[]>();
  for (const { fx, day } of [...rows].sort((a, b) => a.day.localeCompare(b.day) || a.fx.kickoff_unix - b.fx.kickoff_unix)) {
    days.set(day, [...(days.get(day) ?? []), fx]);
  }
  return { days, todaysMatches: rows.filter(row => row.day === today).map(row => row.fx) };
}
