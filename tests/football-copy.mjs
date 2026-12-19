import test from "node:test";
import assert from "node:assert/strict";
import { privateCopy } from "../scripts/public-copy.mjs";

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
