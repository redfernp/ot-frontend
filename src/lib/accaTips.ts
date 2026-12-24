// Acca tips page: read the accas the paul365 plugin writes into the WordPress
// page /football-acca-tips/ (Acca of the Day plus one acca per country or
// competition), so the Astro page can lay them out as cards.
import { parseFragment } from "parse5";
import type { Snapshot, SnapshotPost, SnapshotSeo } from "./snapshot";
import { leagueTier } from "./footballTiers";
import { rateAcca, type Rating } from "./battery";
import { cmsLinkToPath } from "./cmsContent";
import { BATTERY_FROM, linkDay, rateLink } from "./tipBattery";
import { elements, text, attr, hasClass, find, pathOf } from "./bestTips";

type Root = Parameters<typeof elements>[0];

export type AccaLeg = {
  fixture: string;
  competition: string;
  /** "Sun 17:30" from the plugin, used when the tip post is not in the snapshot. */
  koLabel: string;
  /** ISO kick-off from the tip post. */
  kickoff: string;
  pick: string;
  odds: number | null;
  rating: Rating | null;
  href: string;
  tier: number;
};

export type Acca = { name: string; legs: AccaLeg[]; odds: number | null; rating: Rating | null };
export type AccaDay = { label: string; accas: Acca[] };

export type AccaPage = {
  title: string;
  seo: SnapshotSeo | undefined;
  dateLine: string;
  today: Acca[];
  /** Accas the plugin left out today because there were not enough strong legs. */
  missing: string[];
  history: AccaDay[];
  afterHtml: string;
};

const END = "<!-- oddstips-strong-tips:end -->";

function legsOf(card: ReturnType<typeof find>, posts: Map<string, SnapshotPost>): AccaLeg[] {
  const legs: AccaLeg[] = [];
  for (const li of elements(card)) {
    if (li.tagName !== "li") continue;
    const fixtureEl = find(li, "ot-acca__fixture");
    const link = [...elements(fixtureEl)].find(el => el.tagName === "a");
    const small = text([...elements(fixtureEl)].find(el => el.tagName === "small"));
    const pickEl = find(li, "ot-acca__pick");
    const pick = text([...elements(pickEl)].find(el => el.tagName === "strong"));
    const odds = Number(text(pickEl).match(/@\s*([\d.]+)/)?.[1]);
    const fixture = text(link);
    if (!link || !fixture || !pick) continue;
    // "<small>Sun 17:30, Spain Segunda</small>"
    const comma = small.indexOf(",");
    const post = posts.get(pathOf(attr(link, "href")));
    const href = post?.redirectTo ?? post?.uri ?? (cmsLinkToPath(attr(link, "href")) ?? "");
    legs.push({
      fixture,
      competition: comma >= 0 ? small.slice(comma + 1).trim() : small,
      koLabel: comma >= 0 ? small.slice(0, comma).trim() : "",
      kickoff: post?.eventStart ?? "",
      pick,
      odds: odds > 0 ? odds : null,
      rating: (linkDay(href) ?? "") >= BATTERY_FROM ? rateLink(href, fixture, pick) : null,
      href,
      tier: post ? leagueTier(post, fixture) : 3,
    });
  }
  return legs;
}

/** Walk the fragment in order: each h2/h3 names the acca, the card or empty note after it belongs to it. */
function accasOf(root: Root | undefined, posts: Map<string, SnapshotPost>) {
  const accas: Acca[] = [];
  const missing: string[] = [];
  let name = "";
  for (const el of elements(root)) {
    if ((el.tagName === "h2" || el.tagName === "h3") && !hasClass(el, "ot-strong__history-title")) {
      name = text(el);
    } else if (hasClass(el, "ot-acca__card") && name) {
      const legs = legsOf(el, posts);
      const total = text(find(el, "ot-acca__total"));
      const odds = Number(total.match(/odds\s*([\d.]+)/i)?.[1]);
      const rating = rateAcca(legs.map(l => l.rating));
      // From the first battery day we only publish an acca if we priced every leg.
      const old = legs.every(l => (linkDay(l.href) ?? "") < BATTERY_FROM);
      if (legs.length && (rating || old)) accas.push({ name, legs, odds: odds > 0 ? odds : null, rating });
      else if (legs.length) missing.push(name);
      name = "";
    } else if (hasClass(el, "ot-strong__empty") && name) {
      missing.push(name);
      name = "";
    }
  }
  return { accas, missing };
}

export function loadAccaPage(snapshot: Snapshot, uri: string, historyDays = 7): AccaPage | null {
  const page = snapshot.pages.find(p => p.uri === uri);
  if (!page?.content) return null;
  const html = page.content;
  const posts = new Map(snapshot.posts.map(p => [p.uri, p]));

  const end = html.indexOf(END);
  const body = end >= 0 ? html.slice(0, end) : html;
  const afterHtml = end >= 0 ? html.slice(end + END.length) : "";
  const split = body.indexOf("ot-strong__history-title");
  const todayRoot = parseFragment(split >= 0 ? body.slice(0, body.lastIndexOf("<h2", split)) : body);
  const historyRoot = split >= 0 ? parseFragment(body.slice(body.lastIndexOf("<h2", split))) : undefined;

  const history: AccaDay[] = [];
  for (const details of elements(historyRoot)) {
    if (details.tagName !== "details") continue;
    const summary = [...elements(details)].find(el => el.tagName === "summary");
    const label = text(summary).replace(/\s*\(\d+ accas?\)\s*$/, "");
    const { accas } = accasOf(details, posts);
    if (accas.length) history.push({ label, accas });
    if (history.length >= historyDays) break;
  }

  const { accas, missing } = accasOf(todayRoot, posts);
  return {
    title: page.title,
    seo: page.seo,
    dateLine: text(find(todayRoot, "ot-strong__date")),
    today: accas,
    missing,
    history,
    afterHtml,
  };
}

// Readers are mostly in the UK and Ireland: show the Acca of the Day first,
// then the UK acca, then European competitions, then the other countries.
const ORDER = [/of the day/i, /^UK\b/i, /champions league|europa|conference/i];
export function orderAccas(accas: Acca[]): Acca[] {
  const rank = (a: Acca) => {
    const i = ORDER.findIndex(re => re.test(a.name));
    return i >= 0 ? i : ORDER.length;
  };
  return accas.map((a, i) => ({ a, i })).sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i).map(({ a }) => a);
}

const ukTime = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London",
});

export function legKickoff(leg: AccaLeg) {
  if (!leg.kickoff) return leg.koLabel;
  const d = new Date(leg.kickoff);
  return Number.isFinite(d.getTime()) ? ukTime.format(d).replace(",", "") : leg.koLabel;
}
