import test from "node:test";
import assert from "node:assert/strict";
import { leagueTier, listRegion, matchDays, matchRegion, matchTier, postRegion, topPick } from "../src/lib/footballTiers.ts";

const dateKey = d => d.toISOString().slice(0, 10);
const date = "2026-12-19";
const post = (databaseId, slug, day = date) => ({
  databaseId, uri: "/" + databaseId + "/", eventStart: day + "T12:00:00Z",
  categories: { nodes: [{ slug: "football" }, { slug }] },
});

test("priority, strongest in tier, fallback and no pick", () => {
  const choose = rows => topPick(rows, row => row.tier, row => row.p);
  const rows = [{ tier: 3, p: 99 }, { tier: 2, p: 90 }, { tier: 1, p: 60 }, { tier: 1, p: 71 }];
  assert.equal(choose(rows), rows[3]);
  assert.equal(choose(rows.slice(0, 2)), rows[1]);
  assert.equal(choose(rows.slice(0, 1)), rows[0]);
  assert.equal(choose([{ tier: Infinity, p: 99 }]), undefined);
  assert.equal(choose([]), undefined);
});

test("WP and engine agree on mixed internationals and WSL", () => {
  for (const [home, expected] of [["England", 1], ["Argentina", 3]]) {
    assert.equal(matchTier({ competition: "World Cup", home, away: "Japan" }), expected);
    assert.equal(leagueTier(post(1, "world-cup"), home + " v Japan"), expected);
  }
  assert.equal(leagueTier(post(2, "england-fa-womens-super-league")), 2);
  assert.equal(leagueTier(post(3, "unknown")), 3);
});

test("one group per day, next kickoff first, league priority on ties, no match lost", () => {
  const fx = (competition, day, kickoff_unix) => ({ competition, kickoff: "2026-12-" + day, kickoff_unix });
  const rows = [fx("Unknown", 19, 1), fx("Italy Serie B", 19, 3), fx("Italy Serie A", 19, 3),
    fx("England Premier League", 20, 5), fx("England Premier League", 19, 4), fx("Italy Serie A", 18, 0)];
  const { days, todaysMatches } = matchDays(rows, date, dateKey);
  assert.deepEqual([...days.keys()], ["2026-12-19", "2026-12-20"]);
  assert.deepEqual([...days.values()].flat(), [0, 2, 1, 4, 3].map(i => rows[i]));
  assert.deepEqual(todaysMatches, [4, 2, 1, 0].map(i => rows[i]));
});

test("every competition has one region", () => {
  for (const [competition, region] of [["England Premier League", "uk"], ["Republic of Ireland Premier Division", "uk"],
    ["Northern Ireland NIFL Premiership", "uk"], ["Greece Super League", "europe"], ["Europe UEFA Champions League", "europe"],
    ["Egypt Premier League", "international"], ["World Cup", "international"], ["Unknown", "international"]]) {
    assert.equal(matchRegion({ competition }), region, competition);
  }
});

test("Our best bet never upgrades a specialist, banker or builder", async () => {
  const { leagueChoices } = await import("../src/lib/leagueMarkets.ts");
  const fx = { probabilities: [], tips: [
    { role: "main", market: "corners" }, { role: "banker", market: "goals" },
    { role: "builder", market: "bet_builder" },
  ] };
  const best = () => leagueChoices(fx).find(row => row.id === "best").pick;
  assert.equal(best(), undefined);
  fx.tips.push({ role: "main", market: "double_chance", evidence: "Home or draw", model_prob: .64 });
  assert.equal(best().label, "Home or draw");
});

test("1X2 list regions", () => {
  const at = (competition, country) => listRegion({ competition, country });
  assert.equal(at("England National League", "England"), "uk");
  assert.equal(at("Portugal Liga NOS", "Portugal"), "europe");
  assert.equal(at("Egypt Premier League", "Egypt"), "world");
  assert.equal(at("UEFA Nations League", "International"), "europe");
  assert.equal(at("Africa Cup of Nations", "International"), "world");
  const wp = uri => postRegion({ categories: { nodes: [{ uri: "/football/" }, { uri }] } });
  assert.equal(wp("/football/scotland/scotland-premiership/"), "uk");
  assert.equal(wp("/football/spain/spain-la-liga/"), "europe");
  assert.equal(wp("/football/brazil/brazil-serie-a/"), "world");
});
