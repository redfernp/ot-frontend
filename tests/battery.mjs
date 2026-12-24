import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { bars, rateAcca, rateBet, rateBuilder } from "../src/lib/battery.ts";

const game = (day, p, extra = {}) => ({
  home: "Alpha FC", away: "Beta", kickoff: `2026-${day}T15:00:00Z`,
  probabilities: [
    ["Both teams to score", "Yes", p], ["Both teams to score", "No", 1 - p], ["Total goals", "Over 2.5 goals", p],
    ["Match result", "Alpha FC to win", p], ["Match result", "Draw", .2], ["Match result", "Beta to win", .8 - p],
    ["Double chance", "Alpha FC or draw", p + .2], ["Double chance", "Beta or draw", 1 - p], ["Double chance", "Either team to win", .8],
    ["Win to nil", "Alpha FC to win to nil", p / 2], ["Win to nil", "Beta to win to nil", .1],
    ["Team goals", "Alpha FC to score 1+", .9], ["Team goals", "Beta to score 1+", .6], ["Team goals", "Beta to score 2+", .3],
    ["Corners", "Over 7.5 corners", .7], ["Corners", "Under 11.5 corners", .75],
  ].map(([group, selection, prob]) => ({ group, selection, prob })),
  player_props: { condition: "", rows: [{ group: "First goalscorer", selection: "A Player", prob: .1 }, { group: "Anytime goalscorer", selection: "A Player", prob: .4 }] },
  top_scores: [{ score: "1-0", p: .12 }],
  builder: { size: 3, scale: 100, grid: [5, 6, 7, 8, 9, 10, 11, 4, 3] },
  tips: [{ role: "main", model_prob: .9 }, { role: "builder", model_prob: p / 2 }],
  ...extra,
});
const rate = (bet, g, games = [g], market) => rateBet(bet, "Alpha v Beta", g, games, market);

test("strength is the share of games a bet beats", () => {
  const games = [.4, .5, .6, .7].map(p => game("01-01", p));
  assert.deepEqual(rate("Both Teams To Score", games[2], games), { chance: .6, strength: 63 });
  assert.equal(rate("Over 2.5 Goals", games[3], games).strength, 88);
  assert.deepEqual(rateBuilder(games[0], games), { chance: .2, strength: 13 });
});

test("every bet type reads its own chance", () => {
  const g = game("01-01", .6);
  const chances = {
    "Alpha to win": .6, "Beta to win": .2, "Draw": .2, "Both teams to score: no": .4, "Alpha or draw": .8, "Either team to win": .8,
    "Alpha to win to nil": .3, "Beta to score 1+": .6, "Beta to score 2+": .3, "Over 7.5 corners": .7, "1-0": .12, "Correct score 2-1": .04,
  };
  for (const [bet, chance] of Object.entries(chances)) assert.ok(Math.abs(rate(bet, g).chance - chance) < 1e-9, bet);
  assert.equal(rate("A Player", g, [g], "Anytime goalscorer").chance, .4);
});

test("no rating without a chance we can read", () => {
  const g = game("01-01", .6);
  for (const bet of ["Over 9.5 corners", "Gamma to win", "Over 3.5 Goals", "7-0", "A Player"]) assert.equal(rate(bet, g), null, bet);
  assert.equal(rate("A Player", { ...g, player_props: null }, [g], "Anytime goalscorer"), null);
});

test("later games never change a past rating", () => {
  const past = Array.from({ length: 210 }, (_, i) => game("01-01", i / 210));
  const tip = game("01-02", .5);
  const before = rate("Both Teams To Score", tip, [...past, tip]);
  const later = Array.from({ length: 300 }, () => game("01-03", .9));
  assert.deepEqual(rate("Both Teams To Score", tip, [...later, ...past, tip]), before);
});

test("five bars, twenty points each", () => {
  assert.deepEqual([1, 19, 20, 39, 40, 60, 79, 80, 99].map(bars), [1, 1, 2, 2, 3, 4, 4, 5, 5]);
});

test("an acca needs every leg rated", () => {
  assert.deepEqual(rateAcca([{ chance: .5, strength: 80 }, { chance: .5, strength: 41 }]), { chance: .25, strength: 61 });
  assert.equal(rateAcca([{ chance: .5, strength: 80 }, null]), null);
  assert.equal(rateAcca([]), null);
});

test("every bet the engine publishes can be rated", () => {
  const dir = new URL("../engine/data/fixtures/", import.meta.url);
  const games = fs.readdirSync(dir).filter(f => f.endsWith(".json")).flatMap(f => JSON.parse(fs.readFileSync(new URL(f, dir), "utf8")).fixtures);
  const missing = [];
  for (const g of games) {
    const fixture = `${g.home} v ${g.away}`;
    for (const h of g.hub_picks ?? []) if (!rateBet(h.selection, fixture, g, games, h.market)) missing.push([fixture, h.market, h.selection]);
    for (const t of g.tips) {
      const rating = t.role === "builder" ? rateBuilder(g, games) : t.role === "banker" ? rateBet(t.evidence, fixture, g, games) : true;
      if (!rating) missing.push([fixture, t.role, t.evidence]);
    }
    if (g.top_scores.length && !rateBet(g.top_scores[0].score, fixture, g, games)) missing.push([fixture, "score"]);
  }
  assert.deepEqual(missing, []);
});
