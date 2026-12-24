// The daily morning email (the Daily Shortlist): our shortlist for the day, built from the same engine
// files as the site, so the email and the pages always agree.
//
// What goes in (council, 11 and 12 Dec 2026; Paul, 22 Dec 2026):
// - Tips only: no bookmaker offers (Paul, 23 Dec 2026), so it reads as information,
//   not a betting product. The offer line below is switched off (DAILY_OFFERS).
// - The banker, the acca and the bet builder, from Tier 1 leagues only (UK and
//   Irish football plus the big European leagues). A Tier 3 pick never goes in.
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
import { LADDER, fracValue, racesOn, topRatedNap, courseName, raceAnchor, type Race, type Runner } from "./racing";
import { emailShell, masthead, SITE, WELCOME_TERMS } from "../../newsletter/sequences.mjs";
import SPECIAL_DAYS from "../../newsletter/special-days.js";

type SpecialDay = { lead: number; matches: number[]; leadLabel: string; subject: string; preview: string; intro: string };
/** A one-off email for this date, if Paul approved one. */
const specialDay = (day: string) => (SPECIAL_DAYS as Record<string, SpecialDay>)[day];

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

export type FootballPicks = { banker: Tip | null; acca: Tip[]; builder: Tip | null; /** One-off days only: our pick in the main game. */ lead?: Tip | null };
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

/** The football shortlist for one day: each block from Tier 1, or from Tier 2
 *  when Tier 1 has nothing for that block (Paul, 22 Dec 2026). Tier 3 never,
 *  except on a one-off day (newsletter/special-days.js). */
export function footballPicks(day: string): FootballPicks {
  const all = tipsOn(day);
  const special = specialDay(day);
  if (special) {
    const lead = picksFrom(all.filter((t) => t.match_id === special.lead)).banker;
    return { ...picksFrom(all.filter((t) => special.matches.includes(t.match_id) && t.match_id !== special.lead)), lead };
  }
  const one = picksFrom(all.filter((t) => t.tier === 1));
  const two = picksFrom(all.filter((t) => t.tier === 2));
  return {
    banker: one.banker ?? two.banker,
    acca: one.acca.length ? one.acca : two.acca,
    builder: one.builder ?? two.builder,
  };
}

/** Top Rated NAP of the day (see topRatedNap in racing.ts). */
export async function racingPick(day: string): Promise<RacingPick> {
  return topRatedNap(await racesOn(day));
}

// ---------------------------------------------------------------- wording

const ukTime = (unix: number) =>
  new Date(unix * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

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
function door(name: string, page?: string): string {
  const p = page ? `&amp;p=${page}` : "";
  return `${SITE}/e/${name}/?r={{contact.fields.ref}}${p}`;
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

/** One-off days: our single in the main game. Decimal price too, for readers outside the UK. */
function leadBlock(t: Tip, label: string): string {
  return card(label, [
    `<p style="margin:0 0 4px;font-size:19px;font-weight:800;line-height:1.3;">${esc(betLine(t))}</p>`,
    P(`${meta(t)} GMT &middot; around ${t.price.toFixed(2)} (${frac(t.price)}) this morning`, SMALL),
    t.stat_line ? P(esc(t.stat_line)) : "",
    P(`<a href="${door("banker", matchPage(t))}" style="${LINK}">See our full match preview</a>`, "margin:0;"),
  ].join("\n"));
}

function bankerBlock(t: Tip, special = false): string {
  const page = matchPage(t);
  return card("Today's banker", [
    `<p style="margin:0 0 4px;font-size:19px;font-weight:800;line-height:1.3;">${esc(betLine(t))}</p>`,
    P(`${meta(t)}${special ? " GMT" : ""} &middot; around ${special ? `${t.price.toFixed(2)} (${frac(t.price)})` : frac(t.price)} this morning`, SMALL),
    t.stat_line ? P(esc(t.stat_line)) : "",
    P(`Our most confident pick ${special ? "of today&rsquo;s three games" : "today"}, though no bet is a certainty. <a href="${door("banker", page)}" style="${LINK}">See the stats behind it</a>`, "margin:0;"),
  ].join("\n"));
}

function accaBlock(legs: Tip[]): string {
  const price = legs.reduce((x, t) => x * t.price, 1);
  const rows = legs.map((t) => {
    const page = matchPage(t);
    const name = esc(betLine(t));
    return `<li style="margin:0 0 6px;">${page ? `<a href="${door("acca", page)}" style="${LINK}">${name}</a>` : name} <span style="${SMALL}">${ukTime(t.kickoff_unix)}</span></li>`;
  }).join("");
  return card(`Our ${legs.length}-fold acca`, [
    `<ul style="margin:0 0 10px;padding-left:20px;">${rows}</ul>`,
    P(`£10 returns about £${Math.round(price * 10)} at this morning&rsquo;s prices (around ${frac(price)}). Prices change, and every leg has to win.`, "margin:0;" + SMALL),
  ].join("\n"));
}

function builderBlock(t: Tip, special = false): string {
  const page = matchPage(t);
  const legs = (t.leg_detail ?? []).map((l) => `<li style="margin:0 0 4px;">${esc(l.label)}</li>`).join("")
    || `<li>${esc(t.evidence)}</li>`;
  return card("Bet builder of the day", [
    `<p style="margin:0 0 4px;font-size:17px;font-weight:800;">${esc(t.home)} v ${esc(t.away)}</p>`,
    P(`${meta(t)}${special ? " GMT" : ""}`, SMALL),
    `<ul style="margin:0 0 10px;padding-left:20px;">${legs}</ul>`,
    P(`We price it around ${special ? `${t.price.toFixed(2)} (${frac(t.price)})` : frac(t.price)}; check the price before you bet. <a href="${door("builder", page)}" style="${LINK}">Why these legs go together</a>`, "margin:0;"),
  ].join("\n"));
}

function racingBlock(pick: NonNullable<RacingPick>): string {
  const { race, runner } = pick;
  const href = `${door("racing", "/horse-racing-tips/")}#${raceAnchor(race)}`;
  const price = runner.tissueFrac ? `our price ${esc(runner.tissueFrac)}` : "";
  const chance = runner.chance != null ? `a ${Math.round(runner.chance)}% chance` : "";
  return card("Top Rated NAP of the day", [
    `<p style="margin:0 0 4px;font-size:19px;font-weight:800;">${esc(runner.horse)}</p>`,
    P(`${esc(race.time)} ${esc(courseName(race.course))}${race.going ? ` &middot; ${esc(race.going)}` : ""}${price ? ` &middot; ${price}` : ""}`, SMALL),
    P(`Our highest-rated runner on today&rsquo;s cards${chance ? `: we give it ${chance} on form, connections and conditions` : ""}. <a href="${href}" style="${LINK}">See the race</a>`, "margin:0;"),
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

type Result = { line: string; won: boolean | null; score: string | null };

function results(day: string, racing: RacingPick): Result[] {
  const { banker, acca, builder, lead } = footballPicks(day);
  const out: Result[] = [];
  const seen = new Set<string>();
  const add = (t: Tip | null, label: string) => {
    if (!t || seen.has(t.id)) return;
    seen.add(t.id);
    const settled = t.status === "settled" && (t.result === "won" || t.result === "lost");
    out.push({ line: `${label}: ${betLine(t)}`, won: settled ? t.result === "won" : null, score: t.note?.replace(/^FT\s*/, "") ?? null });
  };
  add(lead ?? null, "Main game");
  add(banker, "Banker");
  for (const t of acca) add(t, "Acca leg");
  add(builder, "Bet builder");
  if (builder) out[out.length - 1].line = `Bet builder: ${builder.home} v ${builder.away}`;
  if (racing) {
    const f = racing.runner.finish;
    out.push({
      line: `NAP: ${racing.runner.horse}, ${racing.race.time} ${courseName(racing.race.course)}`,
      won: f == null || f === "Void" ? null : f === "1",
      score: f && f !== "1" && f !== "Void" ? `finished ${f}` : null,
    });
  }
  return out;
}

function resultsBlock(rows: Result[]): string {
  const list = rows.map((r) => {
    const tag = r.won == null
      ? `<span style="color:#5a6478;font-weight:700;">Not settled</span>`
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
  /** False when there is nothing worth sending (no Tier 1 football, no racing). */
  sendable: boolean;
};

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export async function dailyEmail(day: string, edition: "uk" | "intl"): Promise<DailyEmail> {
  const yesterday = addDays(day, -1);
  const { banker, acca, builder, lead } = footballPicks(day);
  const racing = await racingPick(day);
  const past = results(yesterday, await racingPick(yesterday));
  const settled = past.filter((r) => r.won != null);
  const won = settled.filter((r) => r.won).length;

  const special = specialDay(day);
  const subject = special ? special.subject : banker
    ? `Today's banker: ${betLine(banker)}`
    : racing ? `Today's Top Rated NAP runs at ${racing.race.time} ${courseName(racing.race.course)}` : "Today's picks from OddsTips";
  const extras = [acca.length ? "the acca" : "", builder ? "a bet builder" : "", racing && banker ? "our Top Rated NAP" : ""].filter(Boolean);
  const plus = special ? special.preview : extras.length ? `Plus ${extras.join(", ").replace(/, ([^,]*)$/, " and $1")}.` : "";
  const preview = settled.length
    ? `Yesterday: ${won} of ${settled.length} won. ${plus}`.trim()
    : plus || "Today's shortlist from OddsTips.";

  const greeting = settled.length
    ? `Morning. Yesterday our picks went ${won} from ${settled.length}; they&rsquo;re all at the bottom, the losers too. Here&rsquo;s what we&rsquo;d back today.`
    : "Morning. Here&rsquo;s what we&rsquo;d back today.";
  const intro = special
    ? greeting.replace(/ Here&rsquo;s what we&rsquo;d back today\.$/, "") + `</p><p style="margin:0 0 14px;">${special.intro}`
    : greeting;
  const noFootball = !lead && !banker && !builder
    ? P("No football we&rsquo;d back today: we only send picks from the leagues we cover properly.")
    : "";

  const body = [
    P(intro),
    lead && special ? leadBlock(lead, special.leadLabel) : "",
    banker ? bankerBlock(banker, Boolean(special)) : "",
    acca.length ? accaBlock(acca) : "",
    builder ? builderBlock(builder, Boolean(special)) : "",
    noFootball,
    racing ? racingBlock(racing) : "",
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
        rightSub: racing || !special ? "Football & racing" : "Football",
      }),
    }),
    sendable: Boolean(lead || banker || builder || racing),
  };
}
