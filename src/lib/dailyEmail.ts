// The daily morning email (the Daily Shortlist): our shortlist for the day, built from the same engine
// files as the site, so the email and the pages always agree.
//
// What goes in (council, 11 and 12 Dec 2026; Paul, 22 Dec 2026):
// - Tips only: no bookmaker offers (Paul, 23 Dec 2026), so it reads as information,
//   not a betting product. The offer line below is switched off (DAILY_OFFERS).
// - The banker, the acca and the bet builder, from Tier 1 leagues (UK and Irish
//   football plus the big European leagues), then Tier 2. Tier 3 only on a day
//   with nothing in either, African leagues first (Paul, 25 Dec 2026).
// - Our top-rated runner of the day from the racing cards.
// - Yesterday's email picks with their results, losers included.
// - An open loop: one game we will have tomorrow.
//
// CAP and safer gambling rules, applied to every line written here:
// - No claim of certainty. "Banker" is always explained as our most confident
//   pick, and the email says no bet is a sure thing.
// - No urgency ("bet now", "last chance"), no "win big", nothing that links
//   betting to money worries, success, or being one of the lads.
// - Past results are stated exactly, wins and losses alike.
// - The offer states its significant conditions in the email (key terms), never
//   names the bookmaker next to the figures, and links to our bridge page.
// - Prices are "this morning's" and the email says they change.
//
// Picks for a day are a pure function of that day's tips file, so tomorrow's
// email can rebuild today's picks and report how they did.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { coreBet } from "./coreBets";
import { matchSlug, statPackFixtures, type EngineTip } from "./engineTips";
import { betfredPick } from "./betfredPick";
import { LADDER, fracValue, racesOn, allNaps, napOn, courseName, raceAnchor, GOING, type Race, type Runner } from "./racing";
import { emailShell, masthead, SITE, WELCOME_TERMS } from "../../newsletter/sequences.mjs";
import SPECIAL_DAYS, { LATE_DAYS, NAP_NOTES, SKIP_MATCHES } from "../../newsletter/special-days.js";
import SENT_PICKS from "../../newsletter/sent-picks.js";
import { pickCode, racingCode, sendfoxCampaigns, sentOn } from "../../newsletter/sent-from-sendfox.js";
import registry from "../../engine/data/leagues.json" with { type: "json" };

type SpecialDay = { lead: number; matches: number[]; leadLabel: string; subject: string; preview: string; intro: string };
/** A one-off email for this date, if Paul approved one. */
const specialDay = (day: string) => (SPECIAL_DAYS as Record<string, SpecialDay>)[day];

type LateDay = { football: string; racing: string; lead?: string };
/** Set when that day's email goes out late: only events from these UK times. */
const lateDay = (day: string) => (LATE_DAYS as Record<string, LateDay>)[day];

/** The daily email's own name, shown under "OddsTips" in the masthead. */
export const DAILY_NAME = "Daily Shortlist";

/** Bookmaker offers in the daily email. Off: tips only (Paul, 23 Dec 2026). */
const DAILY_OFFERS = false;

// Find engine/data/tips by walking up from this file: in the production build
// this module sits at a different depth than in src/, so a fixed "../.." finds
// nothing and the email goes out with no football. The working folder is the
// last resort.
function findTips(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    const p = path.join(dir, "engine", "data", "tips");
    if (fs.existsSync(p)) return p;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return path.resolve(process.cwd(), "engine", "data", "tips");
}
const TIPS = findTips();
const EPL = "England Premier League";
const BANKER_MIN_PRICE = 1.4;

type Tip = EngineTip & {
  tier?: number;
  kickoff_unix: number;
  note?: string | null;
  leg_detail?: { label: string }[];
};

export type FootballPicks = { banker: Tip | null; acca: Tip[]; builder: Tip | null; /** One-off days only: our pick in the main game. */ lead?: Tip | null;
  /** True when the picks come from Tier 3 because nothing bigger is on. */ small?: boolean };
export type RacingPick = { race: Race; runner: Runner } | null;

// ---------------------------------------------------------------- picking

function tipsOn(day: string): Tip[] {
  try {
    const doc = JSON.parse(fs.readFileSync(path.join(TIPS, `${day}.json`), "utf8"));
    return (doc.tips ?? doc) as Tip[];
  } catch {
    return [];
  }
}

const byConfidence = (a: Tip, b: Tip) => b.model_prob - a.model_prob || a.kickoff_unix - b.kickoff_unix;

/** One block of the shortlist from one tier's tips. */
function picksFrom(tips: Tip[]): FootballPicks {
  // One single per match, the one we rate most likely to win.
  const best = new Map<number, Tip>();
  for (const t of tips) {
    if (!["main", "banker"].includes(t.role ?? "") || !coreBet(t) || !(t.price >= 1.2)) continue;
    const have = best.get(t.match_id);
    if (!have || t.model_prob > have.model_prob) best.set(t.match_id, t);
  }
  const singles = [...best.values()].sort(byConfidence);
  // A banker shorter than about 2/5 is not worth a reader's time.
  const banker = singles.find((t) => t.price >= BANKER_MIN_PRICE) ?? null;

  // Acca: the strongest singles from different matches, 3 or 4 legs, each one
  // we give a better than even chance. Fewer than 3 such games, no acca.
  const strong = singles.filter((t) => t.model_prob >= 0.55).slice(0, 4);
  const acca = strong.length >= 3 ? strong.sort((a, b) => a.kickoff_unix - b.kickoff_unix) : [];

  // Bet builder: Premier League first, then the one we rate most likely.
  const builders = tips.filter((t) => t.role === "builder");
  const builder = builders.sort((a, b) =>
    Number(b.competition === EPL) - Number(a.competition === EPL) || byConfidence(a, b))[0] ?? null;

  return { banker, acca, builder };
}

// Most readers so far are in Africa, so its leagues come first on a Tier 3 day.
const AFRICA = new Set(["Africa", "Algeria", "Angola", "Cameroon", "Egypt", "Ethiopia", "Ghana", "Ivory Coast", "Kenya", "Malawi",
  "Morocco", "Mozambique", "Nigeria", "Rwanda", "Senegal", "South Africa", "Tanzania", "Tunisia", "Uganda", "Zambia", "Zimbabwe"]);
const AFRICAN_LEAGUES = new Set(registry.leagues.filter((l) => AFRICA.has(l.country)).map((l) => l.name));

/** The first tier with something for each block wins. */
function firstOf(...pools: FootballPicks[]): FootballPicks {
  return {
    banker: pools.find((p) => p.banker)?.banker ?? null,
    acca: pools.find((p) => p.acca.length)?.acca ?? [],
    builder: pools.find((p) => p.builder)?.builder ?? null,
  };
}

/** The football shortlist for one day: each block from Tier 1, or from Tier 2
 *  when Tier 1 has nothing for that block (Paul, 22 Dec 2026). Tier 3 only when
 *  neither has any pick at all (Paul, 25 Dec 2026), or on a one-off day
 *  (newsletter/special-days.js). */
export function footballPicks(day: string): FootballPicks {
  const late = lateDay(day);
  const all = tipsOn(day).filter((t) => !SKIP_MATCHES.includes(t.match_id) && (!late || ukTime(t.kickoff_unix) >= late.football));
  const special = specialDay(day);
  if (special) {
    const lead = picksFrom(all.filter((t) => t.match_id === special.lead)).banker;
    return { ...picksFrom(all.filter((t) => special.matches.includes(t.match_id) && t.match_id !== special.lead)), lead, small: true };
  }
  const usual = firstOf(picksFrom(all.filter((t) => t.tier === 1)), picksFrom(all.filter((t) => t.tier === 2)));
  if (usual.banker || usual.acca.length || usual.builder) return usual;
  const three = all.filter((t) => t.tier === 3);
  return { ...firstOf(picksFrom(three.filter((t) => AFRICAN_LEAGUES.has(t.competition))), picksFrom(three)), small: true };
}

/** NAP of the Day (locked in Tissue Hub, see napOn in racing.ts). */
export async function racingPick(day: string): Promise<RacingPick> {
  const late = lateDay(day);
  const nap = await napOn(day);
  return nap && late && nap.race.time < late.racing ? null : nap;
}

// ---------------------------------------------------------------- wording

const ukTime = (unix: number) =>
  new Date(unix * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

/** "GMT" in winter; readers abroad need to know whose clock it is. */
const zone = (unix: number) => (ukTime(unix) === new Date(unix * 1000).toISOString().slice(11, 16) ? "GMT" : "UK time");

/** Decimal odds to the nearest UK fraction, e.g. 1.52 -> "1/2". */
export function frac(decimal: number): string {
  const v = decimal - 1;
  let best = LADDER[0];
  for (const f of LADDER) if (Math.abs(fracValue(f) - v) < Math.abs(fracValue(best) - v)) best = f;
  return best === "Evens" ? "evens" : best;
}

/** The bet in plain words, e.g. "Mansfield Town to beat Leyton Orient". */
export function betLine(t: Tip): string {
  const { home, away } = t;
  const sel = String(t.selection);
  switch (t.market) {
    case "1x2":
      return sel === "home" ? `${home} to beat ${away}` : sel === "away" ? `${away} to beat ${home}` : `${home} v ${away} to be a draw`;
    case "double_chance":
      return sel === "1X" ? `${home} to win or draw against ${away}`
        : sel === "X2" ? `${away} to win or draw at ${home}`
        : `${home} v ${away} not to end in a draw`;
    case "goals":
      return `${sel === "over" ? "Over" : "Under"} ${t.line} goals in ${home} v ${away}`;
    case "btts":
      return sel === "yes" ? `Both teams to score in ${home} v ${away}` : `At least one side to fail to score in ${home} v ${away}`;
    default:
      return `${t.evidence} (${home} v ${away})`;
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Tracked link: tags the reader with the door, then opens `page` on our site. */
function door(name: string, page?: string, code?: string): string {
  const p = page ? `&amp;p=${page}` : "";
  // k says which pick this is, so tomorrow's results can be read from the sent email.
  const k = code ? `&amp;k=${code}` : "";
  return `${SITE}/e/${name}/?r={{contact.fields.ref}}${p}${k}`;
}

function matchPage(t: Tip): string | undefined {
  try {
    return `/${matchSlug(t)}/`;
  } catch {
    return undefined; // no page for this match (old or unpublished)
  }
}

const LINK = "color:#092c74;font-weight:700;";
const P = (html: string, extra = "") => `<p style="margin:0 0 14px;${extra}">${html}</p>`;
const SMALL = "font-size:13px;color:#4a5568;";

function card(label: string, inner: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;border:1px solid #dfe5ef;border-radius:10px;">
<tr><td style="padding:14px 16px;">
<p style="margin:0 0 6px;font-size:12px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;color:#a77b1f;">${label}</p>
${inner}
</td></tr></table>`;
}

const meta = (t: Tip) => `${esc(t.competition.replace(/^England /, ""))} &middot; ${ukTime(t.kickoff_unix)}`;

/** One-off days: our single in the main game. */
function leadBlock(t: Tip, label: string): string {
  return card(label, [
    `<p style="margin:0 0 4px;font-size:19px;font-weight:800;line-height:1.3;">${esc(betLine(t))}</p>`,
    P(`${meta(t)} ${zone(t.kickoff_unix)} &middot; around ${t.price.toFixed(2)} (${frac(t.price)}) this morning`, SMALL),
    t.stat_line ? P(esc(t.stat_line)) : "",
    P(`<a href="${door("banker", matchPage(t), pickCode("lead", t.id))}" style="${LINK}">See our full match preview</a>`, "margin:0;"),
  ].join("\n"));
}

// small: a Tier 3 day. Adds the time zone and decimal prices for readers outside the UK.
function bankerBlock(t: Tip, small = false, late = false): string {
  const page = matchPage(t);
  return card(late ? "Tonight's banker" : "Today's banker", [
    `<p style="margin:0 0 4px;font-size:19px;font-weight:800;line-height:1.3;">${esc(betLine(t))}</p>`,
    P(`${meta(t)}${small ? ` ${zone(t.kickoff_unix)}` : ""} &middot; around ${small ? `${t.price.toFixed(2)} (${frac(t.price)})` : frac(t.price)} this morning`, SMALL),
    t.stat_line ? P(esc(t.stat_line)) : "",
    P(`${late ? "Our strongest pick tonight at 2/5 or bigger" : "Our most confident pick today"}, though no bet is a certainty. <a href="${door("banker", page, pickCode("banker", t.id))}" style="${LINK}">See the stats behind it</a>`, "margin:0;"),
  ].join("\n"));
}

function accaBlock(legs: Tip[]): string {
  const price = legs.reduce((x, t) => x * t.price, 1);
  const rows = legs.map((t) => {
    const page = matchPage(t);
    const name = esc(betLine(t));
    return `<li style="margin:0 0 6px;"><a href="${door("acca", page, pickCode("acca", t.id))}" style="${LINK}">${name}</a> <span style="${SMALL}">${ukTime(t.kickoff_unix)}</span></li>`;
  }).join("");
  return card(`Our ${legs.length}-fold acca`, [
    `<ul style="margin:0 0 10px;padding-left:20px;">${rows}</ul>`,
    P(`£10 returns about £${Math.round(price * 10)} at this morning&rsquo;s prices (around ${frac(price)}). Prices change, and every leg has to win.`, "margin:0;" + SMALL),
  ].join("\n"));
}

function builderBlock(t: Tip, small = false): string {
  const page = matchPage(t);
  const legs = (t.leg_detail ?? []).map((l) => `<li style="margin:0 0 4px;">${esc(l.label)}</li>`).join("")
    || `<li>${esc(t.evidence)}</li>`;
  return card("Bet builder of the day", [
    `<p style="margin:0 0 4px;font-size:17px;font-weight:800;">${esc(t.home)} v ${esc(t.away)}</p>`,
    P(`${meta(t)}${small ? ` ${zone(t.kickoff_unix)}` : ""}`, SMALL),
    `<ul style="margin:0 0 10px;padding-left:20px;">${legs}</ul>`,
    P(`We price it around ${small ? `${t.price.toFixed(2)} (${frac(t.price)})` : frac(t.price)}; check the price before you bet. <a href="${door("builder", page, pickCode("builder", t.id))}" style="${LINK}">Why these legs go together</a>`, "margin:0;"),
  ].join("\n"));
}

function racingBlock(pick: NonNullable<RacingPick>, note?: string): string {
  const { race, runner } = pick;
  const href = `${door("racing", "/horse-racing-tips/", racingCode({ time: race.time, course: race.course, horse: runner.horse }))}#${raceAnchor(race)}`;
  const price = runner.tissueFrac ? `our price ${esc(runner.tissueFrac)}` : "";
  const chance = runner.chance != null ? `a ${Math.round(runner.chance)}% chance` : "";
  return card("NAP of the Day", [
    `<p style="margin:0 0 4px;font-size:19px;font-weight:800;">${esc(runner.horse)}</p>`,
    P(`${esc(race.time)} ${esc(courseName(race.course))}${race.going ? ` &middot; ${esc(GOING[race.going] ?? race.going)}` : ""}${price ? ` &middot; ${price}` : ""}`, SMALL),
    note ? P(`<strong>(${esc(note)})</strong>`) : "",
    P(`Our best bet on today&rsquo;s cards${chance ? `: we give it ${chance} on form, connections and conditions` : ""}. <a href="${href}" style="${LINK}">See the race</a>`, "margin:0;"),
  ].join("\n"));
}

/** Our most popular tips pages (Paul, 29 Dec 2026: readers asked where they were). */
const POPULAR: [label: string, door: string, page: string][] = [
  ["1X2 Tips", "football", "/football-1x2-tips/"],
  ["Football Tips", "football", "/football/"],
  ["Banker Bet of the Day", "banker", "/banker-bet-of-the-day/"],
  ["Bet Builder Tips", "builder", "/bet-builder-tips/"],
  ["Footy Acca Tips", "acca", "/football-acca-tips/"],
  ["Correct Score Tips", "football", "/football-correct-score-tips/"],
  ["BTTS Tips", "goals", "/football-btts-tips/"],
  ["Over 2.5 Goals Tips", "goals", "/football-over-2-5-goals-tips/"],
  ["Over 1.5 Goals Tips", "goals", "/football-over-1-5-goals-tips/"],
  ["Horse Racing Tips", "racing", "/horse-racing-tips/"],
];

function popularBlock(): string {
  const cell = ([label, name, page]: typeof POPULAR[number]) =>
    `<td width="50%" style="padding:7px 8px 7px 0;font-size:15px;"><a href="${door(name, page)}" style="${LINK}">${label}</a></td>`;
  const rows = [];
  for (let i = 0; i < POPULAR.length; i += 2) rows.push(`<tr>${POPULAR.slice(i, i + 2).map(cell).join("")}</tr>`);
  return card("Our most popular tips pages", [
    P("Want more than today&rsquo;s shortlist? Our 1X2 page has a prediction for every match we cover, and you can now filter it by UK &amp; Ireland, Europe or Rest of World."),
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("\n")}</table>`,
  ].join("\n"));
}

function offerBlock(): string {
  const pick = betfredPick();
  if (!pick) return "";
  return [
    P(`<strong>Offer bet:</strong> our pick for ${esc(pick.match)} (${esc(pick.kickoff)}) is priced at evens or bigger, so a £10 bet on it qualifies for £50 in free bets for new customers. <a href="${door("offer")}" style="${LINK}">See the bet and the offer</a>`),
    P(esc(WELCOME_TERMS), SMALL),
  ].join("\n");
}

type SentPicks = { lead?: string; banker?: string; acca?: string[]; builder?: string; racing?: { time: string; course: string; horse: string } };

/** What we emailed that day: sent-picks.js if it has the day, else the email SendFox sent. */
async function sentPicks(day: string): Promise<{ picks: SentPicks | null; /** An email went out but its picks are unknown. */ unsure: boolean }> {
  const campaigns = await sendfoxCampaigns(); // read even when recorded, so the build log shows whether it works
  const recorded = (SENT_PICKS as Record<string, SentPicks>)[day];
  if (recorded) return { picks: recorded, unsure: false };
  if (!campaigns) return { picks: null, unsure: true };
  const { sent, picks } = sentOn(campaigns, day);
  return { picks: picks as SentPicks | null, unsure: sent && !picks };
}

/** The runner we emailed that day, or a rebuild from the cards if we have no record of an email. */
async function emailedRacing(day: string, picks: SentPicks | null): Promise<RacingPick> {
  if (!picks) return racingPick(day);
  const sent = picks.racing;
  // Days recorded before racing was kept fall back to the cards; an email read from SendFox had no racing.
  if (!sent) return (SENT_PICKS as Record<string, SentPicks>)[day] ? racingPick(day) : null;
  const race = (await racesOn(day)).find((r) => r.time === sent.time && r.course === sent.course);
  const runner = race?.cards.find((c) => c.horse === sent.horse);
  // A horse withdrawn after we sent is dropped from the results sheet: report it as a non-runner.
  if (!runner && (await allNaps()).some((n) => n.date === day && n.horse === sent.horse && n.finish === "Void")) {
    return { race: { ...sent } as unknown as Race, runner: { horse: sent.horse, finish: "Void" } as Runner };
  }
  if (!race || !runner) throw new Error(`Emailed runner ${sent.horse} is not on the cards for ${day}`);
  return { race, runner };
}

type Result = { line: string; won: boolean | null; off?: boolean; score: string | null };

/** The picks we emailed that day, or a rebuild from the tips file if none were
 *  recorded. A recorded tip that has gone missing stops the email being built. */
function emailedPicks(day: string, sent: SentPicks | null): FootballPicks {
  if (!sent) return footballPicks(day);
  const tips = new Map(tipsOn(day).map((t) => [t.id, t]));
  const get = (id: string): Tip => {
    const t = tips.get(id);
    if (!t) throw new Error(`Emailed pick ${id} is not in the tips for ${day}`);
    return t;
  };
  return {
    lead: sent.lead ? get(sent.lead) : null,
    banker: sent.banker ? get(sent.banker) : null,
    acca: (sent.acca ?? []).map(get),
    builder: sent.builder ? get(sent.builder) : null,
  };
}

function results(day: string, racing: RacingPick, sent: SentPicks | null): Result[] {
  const { banker, acca, builder, lead } = emailedPicks(day, sent);
  const out: Result[] = [];
  const seen = new Set<string>();
  const add = (t: Tip | null, label: string) => {
    if (!t || seen.has(t.id)) return;
    seen.add(t.id);
    const settled = t.status === "settled" && (t.result === "won" || t.result === "lost");
    out.push({ line: `${label}: ${betLine(t)}`, won: settled ? t.result === "won" : null, off: SKIP_MATCHES.includes(t.match_id), score: t.note?.replace(/^FT\s*/, "") ?? null });
  };
  add(lead ?? null, "Main game");
  add(banker, "Banker");
  for (const t of acca) add(t, "Acca leg");
  add(builder, "Bet builder");
  if (builder) out[out.length - 1].line = `Bet builder: ${builder.home} v ${builder.away}`;
  if (racing) {
    const f = racing.runner.finish;
    out.push({
      line: `${lateDay(day) ? "Top Rated" : "NAP"}: ${racing.runner.horse}, ${racing.race.time} ${courseName(racing.race.course)}`,
      won: f == null || f === "Void" ? null : f === "1",
      score: f === "Void" ? "non-runner or void" : f && f !== "1" ? `finished ${f}` : null,
    });
  }
  return out;
}

function resultsBlock(rows: Result[]): string {
  const list = rows.map((r) => {
    const tag = r.won == null
      ? `<span style="color:#5a6478;font-weight:700;">${r.off ? "Postponed" : "Not settled"}</span>`
      : r.won
        ? `<span style="color:#1d7a46;font-weight:800;">Won</span>`
        : `<span style="color:#b3261e;font-weight:800;">Lost</span>`;
    return `<li style="margin:0 0 6px;">${tag} &nbsp;${esc(r.line)}${r.score ? ` <span style="${SMALL}">(${esc(r.score)})</span>` : ""}</li>`;
  }).join("");
  return [
    `<p style="margin:22px 0 8px;font-size:12px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;color:#a77b1f;">Yesterday&rsquo;s picks</p>`,
    `<ul style="margin:0 0 10px;padding-left:20px;list-style:none;">${list}</ul>`,
    P(`Every tip we publish, win or lose, is on <a href="${door("record")}" style="${LINK}">Our Record</a>.`, SMALL),
  ].join("\n");
}

/** One game we will have tomorrow, Premier League first. */
function tomorrowTeaser(day: string): string {
  const next = statPackFixtures()
    .filter((f) => f.tier === 1 && new Date(f.kickoff_unix * 1000).toLocaleDateString("en-CA", { timeZone: "Europe/London" }) === day)
    .sort((a, b) => Number(b.competition === EPL) - Number(a.competition === EPL) || a.kickoff_unix - b.kickoff_unix)[0];
  return next ? P(`<strong>Tomorrow:</strong> ${esc(next.home)} v ${esc(next.away)} is on our list. We&rsquo;ll have the pick in your inbox tomorrow morning.`) : "";
}

// ---------------------------------------------------------------- the email

export type DailyEmail = {
  day: string;
  edition: "uk" | "intl";
  subject: string;
  preview: string;
  html: string;
  /** False when there is nothing worth sending (no football, no racing). */
  sendable: boolean;
  /** Football from Tier 3: confirm every fixture before sending. */
  small: boolean;
  /** We could not confirm which picks went out yesterday: check the results before sending. */
  unsure: boolean;
};

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export async function dailyEmail(day: string, edition: "uk" | "intl"): Promise<DailyEmail> {
  const yesterday = addDays(day, -1);
  const { banker, acca, builder, lead, small = false } = footballPicks(day);
  const racing = await racingPick(day);
  const emailed = await sentPicks(yesterday);
  let unsure = emailed.unsure;
  let past: Result[];
  try {
    past = results(yesterday, await emailedRacing(yesterday, emailed.picks), emailed.picks);
  } catch (err) {
    // A pick we sent is missing from our data. Keep the site building, but the send script stops on this.
    console.warn(`[daily email] ${yesterday}: ${(err as Error).message}`);
    unsure = true;
    past = results(yesterday, await racingPick(yesterday), null);
  }
  const settled = past.filter((r) => r.won != null);
  const won = settled.filter((r) => r.won).length;

  const special = specialDay(day);
  const late = Boolean(lateDay(day));
  const subject = special ? special.subject : banker && late
    ? `Tonight's banker: ${banker.home} v ${banker.away}, ${ukTime(banker.kickoff_unix)}`
    : banker
    ? `Today's banker: ${betLine(banker)}`
    : racing ? `Today's NAP runs at ${racing.race.time} ${courseName(racing.race.course)}` : "Today's picks from OddsTips";
  const extras = [acca.length ? "the acca" : "", builder ? "a bet builder" : "", racing && banker ? "our NAP of the Day" : ""].filter(Boolean);
  const plus = special ? special.preview : extras.length ? `Plus ${extras.join(", ").replace(/, ([^,]*)$/, " and $1")}.` : "";
  const preview = settled.length
    ? `Yesterday: ${won} of ${settled.length} won. ${plus}`.trim()
    : plus || "Today's shortlist from OddsTips.";

  const greeting = settled.length
    ? `Morning. Yesterday our picks went ${won} from ${settled.length}; they&rsquo;re all at the bottom${won < settled.length ? ", the losers too" : ""}. Here&rsquo;s what we&rsquo;d back today.`
    : "Morning. Here&rsquo;s what we&rsquo;d back today.";
  const lateLead = lateDay(day)?.lead?.replace("{won}", String(won)).replace("{of}", String(settled.length));
  const greetingLate = `Afternoon. ${settled.length && lateLead ? `${lateLead} ` : ""}Here&rsquo;s what we&rsquo;d back later today.`;
  const smallIntro = special?.intro ?? "It&rsquo;s a quiet day in our usual leagues, so today&rsquo;s football comes from smaller ones. We have fewer stats on these, so keep stakes small.";
  const intro = small && (lead || banker || builder)
    ? greeting.replace(/ Here&rsquo;s what we&rsquo;d back today\.$/, "") + `</p><p style="margin:0 0 14px;">${smallIntro}`
    : late ? greetingLate : greeting;
  const noFootball = !lead && !banker && !builder
    ? P("No football we&rsquo;d back today: we only send picks from the leagues we cover properly.")
    : "";

  const body = [
    P(intro),
    lead && special ? leadBlock(lead, special.leadLabel) : "",
    banker ? bankerBlock(banker, small, late) : "",
    acca.length ? accaBlock(acca) : "",
    builder ? builderBlock(builder, small) : "",
    noFootball,
    racing ? racingBlock(racing, (NAP_NOTES as Record<string, string>)[day]) : "",
    popularBlock(),
    // Tips only: no bookmaker offers in the daily email, so readers see it as
    // information, not a sales email (Paul, 23 Dec 2026). offerBlock() is kept for
    // later tests; turn it on here only with Paul's say-so.
    DAILY_OFFERS && edition === "uk" ? offerBlock() : "",
    past.length ? resultsBlock(past) : "",
    tomorrowTeaser(addDays(day, 1)),
    P("No bet is a sure thing, so set a budget before you start and stick to it. Enjoy the sport.", "margin:18px 0 4px;"),
    P("<strong>OddsTips Team</strong>", "margin:18px 0 0;"),
  ].filter(Boolean).join("\n");

  const promo = edition === "uk" && body.includes("<strong>Offer bet:</strong>");
  return {
    day,
    edition,
    subject,
    preview,
    html: emailShell(body, {
      promo,
      unsubscribe: true,
      tipsOnly: !promo,
      preheader: preview,
      title: subject,
      header: masthead({
        name: DAILY_NAME,
        right: new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }),
        rightSub: racing || !small ? "Football & racing" : "Football",
      }),
    }),
    sendable: Boolean(lead || banker || builder || racing),
    small: small && Boolean(lead || banker || builder),
    unsure,
  };
}
