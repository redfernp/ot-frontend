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

// Stable on ties, preserving the publisher's ranking.
export function topPick<T>(rows: T[], getTier: (row: T) => number, score: (row: T) => number) {
  let best: T | undefined;
  let bestTier = 3;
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

export function matchDays(fixtures: Fixture[], today: string, dateKey: (date: Date) => string) {
  const days = new Map<string, { day: string; competitions: Map<string, Fixture[]> }>();
  const rows = fixtures.map(fx => ({ fx, tier: matchTier(fx), day: dateKey(new Date(fx.kickoff)) }))
    .filter(row => row.day >= today)
    .sort((a, b) => a.tier - b.tier || a.day.localeCompare(b.day)
      || order(a.fx.competition) - order(b.fx.competition) || a.fx.kickoff_unix - b.fx.kickoff_unix);
  for (const { fx, tier, day } of rows) {
    const key = tier + "/" + day;
    const group = days.get(key) ?? { day, competitions: new Map<string, Fixture[]>() };
    const list = group.competitions.get(fx.competition) ?? [];
    list.push(fx);
    group.competitions.set(fx.competition, list);
    days.set(key, group);
  }
  return { days, todaysMatches: rows.filter(row => row.day === today).map(row => row.fx) };
}
