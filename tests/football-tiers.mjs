import test from "node:test";
import assert from "node:assert/strict";
import { leagueTier, matchDays, matchRegion, matchTier, topPick } from "../src/lib/footballTiers.ts";
import { hubPicks } from "../src/lib/hubPicks.ts";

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

test("longer current table, previous dates, and lowest priority acca leg", () => {
  const posts = [post(1, "unknown"), post(2, "italy-serie-b"), post(3, "italy-serie-a"),
    post(4, "england-premier-league", "2026-12-18")];
  const row = id => `<tr class="ot-strong__row"><td class="ot-strong__fixture"><a href="/${id}/">A v B</a></td>
    <td class="ot-strong__pick"><strong>2-1</strong></td><td class="ot-power__num">51</td></tr>`;
  const pages = [{ uri: "/cs/", content: "<table>" + row(3) + "</table>" }];
  const acca = (power, ...ids) => ({ power, legs: ids.map(post_id => ({ post_id, pick: "H" })) });
  const accas = { all: acca(99, 1, 3), mixed: acca(90, 2, 3), first: acca(60, 3, 3), stale: acca(100, 4, 3) };
  const markets = { cs: { page: "/cs/", tips: [{ tipUrl: "/2/", power: 95 }] } };
  const picks = () => hubPicks({ markets, date, accas }, { posts, pages }, dateKey);
  assert.equal(picks().markets.get("cs").tipUrl, "/3/");
  assert.equal(picks().acca, accas.first);
  accas.first.legs[0].pick = "corners";
  assert.equal(picks().acca, accas.mixed);
  delete accas.first;
  pages[0].content = "ot-strong__history-title" + pages[0].content;
  assert.equal(picks().markets.get("cs").tipUrl, "/2/");
  assert.equal(picks().acca, accas.mixed);
  delete accas.mixed;
  assert.equal(picks().acca, accas.all, "a tier 3 leg only when no better acca is left");
  delete accas.all;
  assert.equal(picks().acca, undefined, "an acca with a leg from another day never qualifies");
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
