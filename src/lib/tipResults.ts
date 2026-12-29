// Results for the plugin's market tips (BTTS, Over 2.5, Over 1.5, Correct Score
// and acca legs). engine/results.py writes the final score of every match
// FootyStats covers, one file per UK date; here each tip is matched to its
// match by date and team names, then settled. A tip we cannot match, or whose
// match is not finished, gets no result rather than a guess.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "engine", "data", "results");

type Match = { id: number; home: string; away: string; ko: number; status: string; hg: number | null; ag: number | null };
export type TipResult = { outcome: "won" | "lost"; score: string };

const byDay = new Map<string, Match[]>();
function matchesOn(day: string): Match[] {
  if (!byDay.has(day)) {
    let rows: Match[] = [];
    try {
      rows = JSON.parse(fs.readFileSync(path.join(DIR, `${day}.json`), "utf8")).matches ?? [];
    } catch { /* no file for that day */ }
    byDay.set(day, rows);
  }
  return byDay.get(day)!;
}

// Words that say nothing about which club it is ("FC", "Club", "Al", "United").
const FILLER = new Set(["fc", "cf", "afc", "sc", "ac", "cd", "sd", "ud", "club", "de", "the", "fk", "sk", "if", "bk",
  "cp", "sv", "vfl", "vfb", "tsg", "rc", "rcd", "ca", "cs", "as", "us", "ss", "ssc", "real", "sporting", "united",
  "city", "town", "al", "el", "calcio", "1", "2"]);

function words(name: string): Set<string> {
  const plain = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ");
  const all = plain.split(/\s+/).filter(Boolean);
  const core = all.filter(w => !FILLER.has(w));
  return new Set(core.length ? core : all);
}

/** 1 for the same club, lower the less alike the names are. */
function likeness(a: string, b: string): number {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  const small = Math.min(A.size, B.size);
  const shared = [...A].filter(w => B.has(w)).length;
  if (shared === small) return 1;
  // "Man Utd" v "Manchester United": count words where one starts the other.
  const prefixed = [...A].filter(x => [...B].some(y => Math.min(x.length, y.length) >= 3 && (x.startsWith(y) || y.startsWith(x)))).length;
  return Math.max(shared / small, (prefixed / small) * 0.9);
}

const SAME_CLUB = 0.75;

function shiftDay(day: string, by: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}

/** The FootyStats match for "Home v Away" on a UK date (or a day either side, for late kick-offs). */
export function findMatch(day: string, fixture: string): Match | null {
  const [home, away] = fixture.split(/\s+v\s+/);
  if (!home || !away) return null;
  let best: { score: number; match: Match } | null = null;
  for (const d of [day, shiftDay(day, -1), shiftDay(day, 1)]) {
    for (const m of matchesOn(d)) {
      const score = Math.min(likeness(home, m.home), likeness(away, m.away));
      if (score >= SAME_CLUB && (!best || score > best.score)) best = { score, match: m };
    }
    if (best && best.score === 1) break;
  }
  return best?.match ?? null;
}

/** Won or lost for one tip, or null when there is no finished match to settle it on. */
export function tipResult(day: string, fixture: string, pick: string): TipResult | null {
  const m = findMatch(day, fixture);
  if (!m || m.status !== "complete" || m.hg == null || m.ag == null) return null;
  const { hg, ag } = m;
  const score = `${hg}-${ag}`;
  const [home, away] = fixture.split(/\s+v\s+/);
  let won: boolean | null = null;

  const p = pick.trim();
  if (/^both teams to score$/i.test(p)) won = hg > 0 && ag > 0;
  else if (/^over ([\d.]+) goals$/i.test(p)) won = hg + ag > Number(p.match(/([\d.]+)/)![1]);
  else if (/^under ([\d.]+) goals$/i.test(p)) won = hg + ag < Number(p.match(/([\d.]+)/)![1]);
  else if (/^\d+-\d+$/.test(p)) won = p === score;
  else if (/^draw$/i.test(p)) won = hg === ag;
  else if (/ to win$/i.test(p)) {
    const team = p.replace(/ to win$/i, "");
    const homeSide = likeness(team, home) >= likeness(team, away);
    won = homeSide ? hg > ag : ag > hg;
  }
  return won == null ? null : { outcome: won ? "won" : "lost", score };
}

/** Won or lost for the match result pick on a game we priced. Matched by id, so no name guessing. */
export function matchResult(day: string, fx: { match_id: number; home: string; away: string }, pick: string): TipResult | null {
  const m = matchesOn(day).find(row => row.id === fx.match_id);
  if (!m || m.status !== "complete" || m.hg == null || m.ag == null) return null;
  const winner = m.hg > m.ag ? `${fx.home} to win` : m.hg < m.ag ? `${fx.away} to win` : "Draw";
  return { outcome: pick === winner ? "won" : "lost", score: `${m.hg}-${m.ag}` };
}

/** "Saturday 19 December 2026" or "Tips for Sunday 20 December 2026." to "2026-12-19". */
export function dayFromLabel(label: string): string | null {
  const m = label.match(/(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/);
  if (!m) return null;
  const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].indexOf(m[2]) + 1;
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

const ukDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
/** UK date of a kick-off, falling back to the page's day. */
export function tipDay(kickoff: string, fallback: string | null): string | null {
  const d = kickoff ? new Date(kickoff) : null;
  return d && Number.isFinite(d.getTime()) ? ukDate.format(d) : fallback;
}
