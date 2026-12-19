import test from "node:test";
import assert from "node:assert/strict";
import { assignPaths, oldTip, pairPosts, projectCategories, categoryRedirects } from "../src/lib/footballRoutes.mjs";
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
