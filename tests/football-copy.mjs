import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { privateCopy, publicCopyCheck } from "../scripts/public-copy.mjs";

test("rule 8 checks public prose, metadata and structured data", () => {
  for (const html of [
    "<p>We backtested the selections over two seasons.</p>",
    "<strong>We do not claim to beat the bookmaker.</strong>",
    "<p>Do these bets beat the bookmaker?</p>",
    "<p>Their prices were better <em>calibrated</em> than ours.</p>",
    '<meta name="description" content="Dixon&ndash;Coles predictions">',
    '<script type="application/ld+json">{"acceptedAnswer":{"text":"The Dixon-Coles method"}}</script>',
    '<script type="application/ld+json">{"name":"Our backtest results"}</script>',
  ]) assert.ok(privateCopy(html), html);
});

test("rule 8 allows live records, ordinary prices, names and implementation code", () => {
  assert.equal(privateCopy('<p>Dixon scored. Both teams to score has a 58% chance.</p>' +
    '<p>Our price 1.72. See our settled record, including profit and loss.</p>' +
    '<style>.backtest { color: red }</style><script>const method = "Dixon-Coles";</script>'), undefined);
});

test("rule 8 warns on WordPress URLs and blocks engine pages only", async t => {
  const dir = await mkdtemp(join(tmpdir(), "ot-copy-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const warnings = [];
  const logger = { info() {}, warn(message) { warnings.push(message); } };
  const scan = () => publicCopyCheck.hooks["astro:build:done"]({ dir, logger });
  async function page(route, markup = "<article>beat the bookies</article>") {
    await mkdir(join(dir, route), { recursive: true });
    await writeFile(join(dir, route, "index.html"), markup);
  }

  for (const route of ["article", "football/england/article", "football-1x2-tips"]) {
    await page(route);
  }
  await scan();
  assert.equal(warnings.length, 3);
  for (const route of ["article", "football/england/article", "football-1x2-tips"]) {
    assert.ok(warnings.some(w => w.includes(" /" + route + "/ (beat the bookies)")));
  }

  for (const route of ["football", "banker-bet-of-the-day", "bet-builder-tips",
    "how-we-pick", "our-record", "a-v-b-football-prediction-20-12-2026",
    "a-v-b-football-prediction-20-12-2026-1500", "football/england", "football/england/league"]) {
    await page(route, route.startsWith("football/") ?
      "<section data-engine-coupons>beat the bookies</section>" : undefined);
    await assert.rejects(scan(), e => e.message.includes(" /" + route + "/ (beat the bookies)"));
    await page(route, "<p>Today's fixtures</p>");
  }
});
