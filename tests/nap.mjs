import test from "node:test";
import assert from "node:assert/strict";
import { chooseNap } from "../src/lib/nap.ts";

// [horse, our price, forecast price, finish]
const race = (rows, date = "2026-12-30") => ({ date, cards: rows.map(([horse, tissue, forecast, finish = null]) => ({ horse, tissue, forecast, finish, chance: 100 / tissue })) });
const nap = (...races) => chooseNap(races, (_, r) => r.forecast ?? null)?.runner.horse ?? null;

test("a horse shorter in the forecast than with us is never the NAP", () => {
  assert.equal(nap(race([["Short", 3.3, 1.91], ["Other", 5, 4]]), race([["Bigger", 3.56, 4.5], ["Rest", 4, 3]])), "Bigger");
});
test("our rating and the market together decide between those left", () => {
  assert.equal(nap(race([["Ours", 3.3, 5], ["A", 4, 2], ["B", 5, 3]]), race([["Both", 3.5, 3.6], ["C", 4, 3.5], ["D", 6, 5]])), "Both");
});
test("non-runners and void races are left out", () => {
  assert.equal(nap(race([["Gone", 2, 3, "NR"], ["In", 4, 5]]), race([["V", 1.5, 3, "Void"]])), "In");
});
test("no forecast prices yet: no NAP", () => {
  assert.equal(nap(race([["A", 2, null], ["B", 3, null], ["C", 4, 5]])), null);
  assert.equal(nap(), null);
});
test("nothing bigger in the forecast: the closest", () => {
  assert.equal(nap(race([["Far", 3, 1.5], ["Near", 4, 3.8]])), "Near");
});
test("days before the new rule keep our shortest price", () => {
  assert.equal(nap(race([["Short", 3.3, 1.91], ["Bigger", 3.56, 4.5]], "2026-12-28")), "Short");
});
