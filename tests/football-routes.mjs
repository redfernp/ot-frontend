import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { builtCategoryMoves, moves, resolveCategoryRedirects } from "../scripts/football-build.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import registryData from "../engine/data/leagues.json" with {type:"json"};
import { categoryIds, assignPaths, oldTip, pairPosts, projectCategories, categoryRedirects, likeness } from "../src/lib/footballRoutes.mjs";
import { onRequest } from "../functions/[[path]].js";
import plan from "../scripts/football-categories.json" with {type:"json"};

const f = {home:"Manchester United",away:"Tottenham Hotspur",match_id:1,competition:"League",stat_pack:{},kickoff:"2026-07-11T23:30:00Z"};
const old = "/man-utd-v-spurs-12-07-2026-free-fixed-odds-tip-football-betting-prediction/";
const target = "/manchester-united-v-tottenham-hotspur-football-prediction-12-07-2026/";
const post = {slug:old.slice(1,-1),uri:old,title:"Man Utd v Spurs – 12-07-2026 Free Fixed Odds Tip",eventStart:f.kickoff,
  categories:{nodes:[{uri:"/football/england/league/",databaseId:9}]}};
const registry = {leagues:[{name:"League",category_ids:[9]}]};
const pair = (posts, fixtures=[f], previous={}) => pairPosts({posts,pages:[]},fixtures,registry,previous).pairs;

test("London day, suffix for later kickoff and WordPress collision",()=>{
  const later = {...f,match_id:2,kickoff:"2026-07-12T14:00:00Z"};
  assert.equal(assignPaths([later,f]).get(1),target);
  assert.equal(assignPaths([later,f]).get(2),target.slice(0,-1)+"-1500/");
  assert.equal(oldTip.test(target),false);
  assert.throws(()=>assignPaths([f],[target.slice(1,-1)]));
  assert.throws(()=>assignPaths([later,f,{...later,match_id:3}]));
});
test("aliases, both teams in order, same UK date, unique published fixture",()=>{
  assert.deepEqual(pair([post]),{[old]:target});
  for (const other of [{eventStart:null},{eventStart:"2026-07-11T21:00:00Z"},{title:"Spurs v Man Utd – 12-07-2026"},
    {title:"Man Utd Women v Spurs – 12-07-2026"},{categories:{nodes:[]}}]) {
    assert.deepEqual(pair([{...post,...other}]),{});
  }
  assert.deepEqual(pair([post],[f,{...f,match_id:2}]),{});
  assert.deepEqual(pair([post],[{...f,stat_pack:null}]),{});
});
test("permanent map survives deletion, missing destination fails closed",()=>{
  assert.deepEqual(pair([],[f],pair([post])),{[old]:target});
  assert.throws(()=>pair([],[],pair([post])));
});
test("the function checks permanent pairs before tombstones for GET and HEAD",async()=>{
  const other = old.replace("spurs","other");
  const env = {ASSETS:{fetch:async url=>Response.json(url.pathname.endsWith("football-pairs.json") ? {[old]:target} : {paths:[old,other]})}};
  const run = (path,method) => onRequest({env,request:new Request("https://example.org"+path+"?a=1",{method}),next:()=>new Response("pass")});
  for (const method of ["GET","HEAD"]) {
    const result = await run(old.slice(0,-1),method);
    assert.equal(result.status,301);
    assert.equal(result.headers.get("location"),"https://example.org"+target+"?a=1");
    assert.equal((await run(other,method)).status,410);
    assert.equal((await run(target,method)).status,200);
  }
});
test("dry-run projection is idempotent and redirects go straight to survivors",()=>{
  const snapshot = {posts:[],categories:[{uri:"/football/",databaseId:359,slug:"football"},
    {uri:plan.rename.oldUrl,databaseId:365,parentId:359,slug:"united-kingdom"}]};
  projectCategories(snapshot,plan);
  const copy = structuredClone(snapshot);
  projectCategories(snapshot,plan);
  assert.deepEqual(snapshot,copy);
  const moves = categoryRedirects(plan);
  for (const dest of Object.values(moves)) assert.equal(moves[dest],undefined);
  assert.equal(plan.fix.length,17);
  assert.equal(plan.merge.length,5);
});

test("International competitions resolve preview and live IDs without moving friendlies", () => {
  const root = {uri:"/football/", databaseId:359, slug:"football"};
  const parent = {uri:"/football/international/", databaseId:362, slug:"international", parentId:359};
  const untouched = plan.unplaced.map(c => ({
    uri:c.oldUrl, slug:c.oldUrl.split("/").at(-2), databaseId:c.id, parentId:362,
  }));
  assert.equal(untouched.length, 15);
  const snapshot = {posts:[], categories:[root, parent, ...untouched]};
  projectCategories(snapshot,plan);
  const competitions = plan.create.filter(c => c.parent === "international");
  assert.equal(competitions.length, 3);
  for (const [i, item] of competitions.entries()) {
    const league = registryData.leagues.find(l => l.category_uri === item.newUrl);
    const term = snapshot.categories.find(c => c.uri === item.newUrl);
    assert.equal(term.name, league.full_name);
    assert.equal(term.parentId, parent.databaseId);
    assert.deepEqual(categoryIds(league, snapshot.categories), league.category_ids);
    term.databaseId = 9000 + i;
    projectCategories(snapshot,plan);
    assert.equal(snapshot.categories.filter(c => c.uri === item.newUrl).length, 1);
    assert.deepEqual(categoryIds(league, snapshot.categories), [9000 + i]);
  }
  assert.ok(untouched.every(c => c.parentId === 362 && c.uri.startsWith(parent.uri)));
});

test("category moves use the closest built ancestor for every missing destination", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "football-moves-"));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const page = uri => {
    fs.mkdirSync(path.join(dir, uri), {recursive:true});
    fs.writeFileSync(path.join(dir, uri, "index.html"), "");
  };
  const source = "/football/united-kingdom/northern-ireland-premier-league-women/";
  const country = "/football/northern-ireland/";
  assert.throws(() => builtCategoryMoves(dir), /Missing football hub/);
  page("/football/");
  assert.ok(builtCategoryMoves(dir).every(([,to]) => to === "/football/"));
  page(country);
  const resolved = new Map(builtCategoryMoves(dir));
  assert.equal(resolved.get(source), country);
  assert.equal(resolved.size, Object.keys(moves).length);
  for (const [from,to] of resolved) {
    assert.equal(to, moves[from].startsWith(country) ? country : "/football/");
  }
  const other = "/football/international/northern-ireland-premier-league-women/";
  const untouched = "# untouched\r\n/football/* /football/elsewhere/ 301\r\n/go/a/ /go/b/ 301";
  const raw = [source, other].map(s => s + " " + moves[source] + " 301\r\n").join("") + untouched;
  const emitted = resolveCategoryRedirects(dir, raw, {info() {}, warn() {}});
  assert.equal(emitted, raw.replaceAll(moves[source], country));
  page(moves[source]);
  assert.equal(new Map(builtCategoryMoves(dir)).get(source), moves[source]);
});

test("Names written differently pair inside one league and day, rivals never do",()=>{
  assert.equal(likeness("Athletic Club Bilbao","Athletic Club"),1);
  assert.equal(likeness("Inverness CT","Inverness Caledonian Thistle"),1);
  assert.equal(likeness("Manchester City","Manchester United"),0);
  assert.equal(likeness("Real Madrid","Real Sociedad"),0);
  const g = {...f,home:"Athletic Club",away:"Real Betis",match_id:2};
  const p = {...post,uri:"/athletic-club-bilbao-v-real-betis-12-07-2026-free-fixed-odds-tip-football-betting-prediction/",
    title:"Athletic Club Bilbao v Real Betis – 12-07-2026 Free Fixed Odds Tip"};
  assert.equal(pair([p],[g])[p.uri],"/athletic-club-v-real-betis-football-prediction-12-07-2026/");
  const city = {...f,home:"Manchester City",away:"Tottenham Hotspur",match_id:3};
  const q = {...post,uri:"/manchester-united-v-spurs-x-12-07-2026-free-fixed-odds-tip-football-betting-prediction/",
    title:"Manchester United v Spurs – 12-07-2026 Free Fixed Odds Tip"};
  assert.equal(pair([q],[city])[q.uri],undefined);
});
