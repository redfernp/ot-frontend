import { resultAcca } from "./coreBets.ts";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import type { Rating } from "./battery";
import type { Snapshot } from "./snapshot";
import type { StrongTip, StrongTipsFile } from "./strongTips";
import { leagueTier, topPick } from "./footballTiers.ts";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];

function* elements(node?: Node): Generator<Element> {
  if (!node) return;
  if ("tagName" in node) yield node;
  if ("childNodes" in node) for (const child of node.childNodes) yield* elements(child);
}

function content(node?: Node): string {
  if (!node) return "";
  if ("value" in node) return node.value;
  return "childNodes" in node ? node.childNodes.map(content).join("").trim() : "";
}

function attr(el: Element, name: string) {
  return el.attrs.find(a => a.name === name)?.value ?? "";
}

function hasClass(el: Element, name: string) {
  return attr(el, "class").split(/\s+/).includes(name);
}

function path(url?: string | null) {
  if (!url) return "";
  try { return new URL(url, "https://example.org").pathname.replace(/\/$/, ""); }
  catch { return ""; }
}

type PickRow = Pick<StrongTip, "fixture" | "tip" | "odds" | "power" | "tipUrl">;
type Rated = PickRow & { rating: Rating | null };

// The JSON feed stops at five. The same plugin publishes a longer ranked
// table in the snapshot. Never include its archived results or unlinked rows.
function* tablePicks(html: string): Generator<PickRow> {
  const table = parseFragment(html.split("ot-strong__history-title", 1)[0]);
  for (const row of elements(table)) {
    if (!hasClass(row, "ot-strong__row")) continue;
    const cells = [...elements(row)];
    const cell = (name: string) => cells.find(el => hasClass(el, name));
    const link = [...elements(cell("ot-strong__fixture"))].find(el => el.tagName === "a");
    const selection = [...elements(cell("ot-strong__pick"))].find(el => el.tagName === "strong");
    const power = content(cell("ot-power__num"));
    const odds = Number(content(cell("ot-strong__odds")));
    if (!link || !content(link) || !content(selection) || !power || !Number.isFinite(Number(power))) continue;
    yield { fixture: content(link), tip: content(selection), power: Number(power),
      odds: odds > 0 ? odds : null, tipUrl: attr(link, "href") };
  }
}

export function hubPicks(data: StrongTipsFile, snapshot: Snapshot, dateKey: (date: Date) => string,
  // Rates a tip from its link. A tip it cannot rate is left out.
  rate?: (tip: PickRow) => Rating | null) {
  // Only resolve posts linked from the current markets and accas. A snapshot
  // can contain thousands of past kickoffs.
  const posts = snapshot.posts;
  function today(post?: Snapshot["posts"][number]) {
    if (!post?.eventStart) return false;
    const kickoff = new Date(post.eventStart);
    return Number.isFinite(kickoff.getTime()) && dateKey(kickoff) === data.date;
  }
  const byId = new Map(posts.map(post => [post.databaseId, post]));
  const byPath = new Map(posts.map(post => [path(post.uri), post]));
  const markets = new Map<string, Rated>();
  for (const [key, market] of Object.entries(data.markets)) {
    const html = snapshot.pages.find(page => page.uri === market.page)?.content;
    const candidates = new Map<string, Rated & { tier: number }>();
    for (const pick of [...market.tips, ...tablePicks(html ?? "")]) {
      const post = byPath.get(path(pick.tipUrl));
      if (!post || candidates.has(post.uri) || !today(post)) continue;
      const linked = { ...pick, tipUrl: post.redirectTo ?? post.uri };
      const rating = rate?.(linked) ?? null;
      if (rate && !rating) continue;
      candidates.set(post.uri, { ...linked, rating, tier: leagueTier(post, pick.fixture) });
    }
    const best = topPick([...candidates.values()], row => row.tier, row => row.rating?.strength ?? row.power);
    if (best) markets.set(key, best);
  }

  // An acca only qualifies if every leg qualifies. Its weakest tier counts.
  const acca = topPick(Object.values(data.accas ?? {}), row => {
    if (!resultAcca(row)) return Infinity;
    return Math.max(...row.legs.map(leg => {
      const post = byId.get(leg.post_id);
      return post && today(post) ? leagueTier(post, leg.fixture) : Infinity;
    }));
  }, row => row.power);
  return { markets, acca };
}
