// Best tips pages (BTTS first): read the ranked tables the paul365 plugin
// writes into the WordPress market page, then pick the best N for UK and Irish
// readers. Tier 1 leagues fill the list first, then tier 2, then tier 3, and
// Power ranks the tips inside each tier.
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import type { Snapshot, SnapshotPost, SnapshotSeo } from "./snapshot";
import { leagueTier } from "./footballTiers";
import type { Rating } from "./battery";
import { cmsLinkToPath } from "./cmsContent";
import { BATTERY_FROM, linkDay, rateLink } from "./tipBattery";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];

export type BestTip = {
  fixture: string;
  competition: string;
  tip: string;
  statsBacked: boolean;
  odds: number | null;
  /** Null on tips from before the battery. */
  rating: Rating | null;
  /** Best first within a tier: our strength, or the published order on older tips. */
  order: number;
  href: string;
  /** ISO kick-off from the tip post; empty when the post is not in the snapshot. */
  kickoff: string;
  /** Kick-off label from the plugin table ("Sun 17:30"), used as the fallback. */
  koLabel: string;
  tier: number;
};

export type BestTipsDay = { label: string; tips: BestTip[] };

export type BestTipsPage = {
  title: string;
  seo: SnapshotSeo | undefined;
  /** "Tips for Sunday 20 December 2026. Updated 08:16 UK time." */
  dateLine: string;
  today: BestTip[];
  history: BestTipsDay[];
  /** Explainer copy the page keeps below the tips (How we pick, What is...). */
  afterHtml: string;
};

export function* elements(node?: Node): Generator<Element> {
  if (!node) return;
  if ("tagName" in node) yield node;
  if ("childNodes" in node) for (const child of node.childNodes) yield* elements(child);
}

export function text(node?: Node): string {
  if (!node) return "";
  if ("value" in node) return node.value;
  return "childNodes" in node ? node.childNodes.map(text).join("").replace(/\s+/g, " ").trim() : "";
}

export const attr = (el: Element, name: string) => el.attrs.find(a => a.name === name)?.value ?? "";
export const hasClass = (el: Element, name: string) => attr(el, "class").split(/\s+/).includes(name);
export const find = (root: Node | undefined, cls: string) => [...elements(root)].find(el => hasClass(el, cls));

export function pathOf(url: string) {
  try { return new URL(url, "https://example.org").pathname; } catch { return ""; }
}

function rowsOf(root: Node | undefined, posts: Map<string, SnapshotPost>): BestTip[] {
  const out: BestTip[] = [];
  for (const row of elements(root)) {
    if (!hasClass(row, "ot-strong__row")) continue;
    const fixtureCell = find(row, "ot-strong__fixture");
    const link = [...elements(fixtureCell)].find(el => el.tagName === "a");
    const small = [...elements(fixtureCell)].find(el => el.tagName === "small");
    const pickCell = find(row, "ot-strong__pick");
    const pick = [...elements(pickCell)].find(el => el.tagName === "strong");
    const power = Number(text(find(row, "ot-power__num")));
    const odds = Number(text(find(row, "ot-strong__odds")));
    const fixture = text(link);
    if (!link || !fixture || !text(pick) || !Number.isFinite(power)) continue;
    const post = posts.get(pathOf(attr(link, "href")));
    const href = post?.redirectTo ?? post?.uri ?? (cmsLinkToPath(attr(link, "href")) ?? "");
    const rated = (linkDay(href) ?? "") >= BATTERY_FROM;
    const rating = rated ? rateLink(href, fixture, text(pick)) : null;
    // We only publish a tip we have priced ourselves.
    if (rated && !rating) continue;
    out.push({
      fixture,
      competition: text(small),
      tip: text(pick),
      statsBacked: /stats/i.test(text([...elements(pickCell)].find(el => el.tagName === "small"))),
      odds: odds > 0 ? odds : null,
      rating,
      order: rating?.strength ?? power,
      href,
      kickoff: post?.eventStart ?? "",
      koLabel: text(find(row, "ot-strong__ko")),
      tier: post ? leagueTier(post, fixture) : 3,
    });
  }
  return out;
}

/** Best first: tier 1 before tier 2 before tier 3, then the stronger tip. */
export function pickBest(tips: BestTip[], count = 10): BestTip[] {
  return tips
    .map((tip, i) => ({ tip, i }))
    .sort((a, b) => a.tip.tier - b.tip.tier || b.tip.order - a.tip.order || a.i - b.i)
    .slice(0, count)
    .map(({ tip }) => tip);
}

export function loadBestTipsPage(snapshot: Snapshot, uri: string, historyDays = 7): BestTipsPage | null {
  const page = snapshot.pages.find(p => p.uri === uri);
  if (!page?.content) return null;
  const html = page.content;
  const posts = new Map(snapshot.posts.map(p => [p.uri, p]));

  const end = html.indexOf("<!-- oddstips-strong-tips:end -->");
  const body = end >= 0 ? html.slice(0, end) : html;
  const afterHtml = end >= 0 ? html.slice(end + "<!-- oddstips-strong-tips:end -->".length) : "";
  const split = body.indexOf("ot-strong__history-title");
  const todayRoot = parseFragment(split >= 0 ? body.slice(0, split) : body);
  const historyRoot = split >= 0 ? parseFragment(body.slice(body.lastIndexOf("<h2", split))) : undefined;

  const history: BestTipsDay[] = [];
  for (const details of elements(historyRoot)) {
    if (details.tagName !== "details") continue;
    const summary = [...elements(details)].find(el => el.tagName === "summary");
    const label = text(summary).replace(/\s*\(\d+ tips?\)\s*$/, "");
    const tips = rowsOf(details, posts);
    if (tips.length) history.push({ label, tips });
    if (history.length >= historyDays) break;
  }

  return {
    title: page.title,
    seo: page.seo,
    dateLine: text(find(todayRoot, "ot-strong__date")),
    today: rowsOf(todayRoot, posts),
    history,
    afterHtml,
  };
}

const ukTime = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London",
});

export function kickoffText(tip: BestTip) {
  if (!tip.kickoff) return tip.koLabel;
  const d = new Date(tip.kickoff);
  return Number.isFinite(d.getTime()) ? ukTime.format(d).replace(",", "") : tip.koLabel;
}
