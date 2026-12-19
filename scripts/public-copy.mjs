// Settled rule 8. Only published results belong in the public record.
// Check rendered pages so CMS content, metadata and FAQ schema are covered too.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "parse5";
import { matchPath } from "../src/lib/footballRoutes.mjs";

const enginePages = new Set([
  "/football/", "/banker-bet-of-the-day/", "/bet-builder-tips/", "/how-we-pick/", "/our-record/",
]);

// Category coupons and WordPress articles share the catch-all route.
function isEnginePage(url, html) {
  return enginePages.has(url) || matchPath.test(url) ||
    (url.startsWith("/football/") && /<section\s[^>]*\bdata-engine-coupons\b/i.test(html));
}

const privateTerms = [
  /\bback[\s-]?test(?:s|ed|ing)?\b/i,
  /\bdixon[\s\u2010-\u2015-]*coles\b/i,
  /\b(?:tempering|fitted corrections?|tuning constants?|score (?:probability )?(?:grid|model)|decay constant)\b/i,
  /\b(?:better calibrated|calibration (?:comparison|error)|well calibrated|probability bands)\b/i,
  /\bbeat(?:ing)? (?:the )?(?:bookmakers?|bookies|closing price|market)\b/i,
  /\b(?:765 fixtures|what the testing actually showed|why accurate tips still lose)\b/i,
];

export function privateCopy(html) {
  // Most pages contain none of the relevant words. Avoid building a DOM for them.
  if (!/back[\s<-]?test|dixon|tempering|fitted|tuning|score[\s<]+(?:probability|grid|model)|decay|calibrat|probability[\s<]+bands|beat(?:ing)?[\s<]|765[\s<]+fixtures|testing actually|accurate tips/i.test(html)) return;
  const chunks = [];
  function visit(node) {
    if (node.tagName === "style") return;
    if (node.tagName === "script") {
      if (node.attrs.some(a => a.name === "type" && a.value === "application/ld+json")) {
        const data = JSON.parse(node.childNodes.map(n => n.value).join(""));
        JSON.stringify(data, (_, value) => {
          if (typeof value === "string") chunks.push(value);
          return value;
        });
      }
      return;
    }
    if (node.nodeName === "#text") chunks.push(node.value);
    for (const attr of node.attrs ?? []) {
      if (["content", "title", "alt", "aria-label"].includes(attr.name)) chunks.push(attr.value);
    }
    node.childNodes?.forEach(visit);
  }
  visit(parse(html));
  const copy = chunks.join(" ").replace(/\s+/g, " ");
  for (const term of privateTerms) {
    const hit = copy.match(term);
    if (hit) return hit[0];
  }
}

export const publicCopyCheck = {
  name: "public-copy-check",
  hooks: {
    "astro:build:done": async ({ dir, logger }) => {
      const root = typeof dir === "string" ? dir : fileURLToPath(dir);
      const files = (await readdir(root, {recursive:true})).filter(f => f.endsWith(".html"));
      async function check(file) {
        const url = "/" + file.replaceAll("\\", "/").replace(/(^|\/)index\.html$/, "$1");
        const html = await readFile(join(root, file), "utf8");
        const engine = isEnginePage(url, html);
        let hit;
        try {
          hit = privateCopy(html);
        } catch (error) {
          if (engine || !(error instanceof SyntaxError)) throw error;
          logger.warn("Invalid JSON-LD in " + url + ". Check structured data.");
          return;
        }
        if (!hit) return;
        const message = "Private methodology in " + url + " (" + hit + "). See settled rule 8.";
        if (engine) throw Error(message);
        logger.warn(message);
      }
      for (let i = 0; i < files.length; i += 24) {
        await Promise.all(files.slice(i, i + 24).map(check));
      }
      logger.info("Checked public copy on " + files.length + " pages.");
    },
  },
};
