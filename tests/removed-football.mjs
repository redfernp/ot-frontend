import fs from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { dropRemovedRedirects, goneFootballPaths, prepareFootball, removedPaths } from "../scripts/football-build.mjs";
import { onRequest } from "../functions/[[path]].js";
import registry from "../engine/data/leagues.json" with {type:"json"};

const redirects = fs.readFileSync("public/_redirects","utf8");
const cat = (databaseId, parentId, uri) => ({id:"c"+databaseId,databaseId,parentId,uri,slug:uri.split("/").at(-2),name:uri,seo:{}});

test("the removal list is clean and sorted",()=>{
  assert.equal(new Set(removedPaths).size,removedPaths.length);
  assert.deepEqual([...removedPaths].sort(),removedPaths);
  for (const p of removedPaths) assert.match(p,/^\/football\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)?$/);
  for (const p of ["/football/","/football/england/","/football/wales/wales-premier-league/","/football/spain/spain-copa-del-rey/",
    "/football/italy/coppa-italia/","/football/germany/germany-dfb-pokal/","/football/scotland/scotland-league-cup/",
    "/football/england/england-fa-womens-super-league/","/football/uefa/uefa-super-cup/"]) assert(!removedPaths.includes(p),p);
});

test("removed categories leave the snapshot, and their old tips keep a football home",()=>{
  const snapshot = {pages:[],posts:[{slug:"x",uri:"/x/",title:"x",eventStart:null,categories:{nodes:[cat(3,2,"/football/japan/japan-j-league/")]}}],
    categories:[cat(1,0,"/football/"),cat(2,1,"/football/japan/"),cat(3,2,"/football/japan/japan-j-league/"),cat(4,1,"/football/england/"),cat(370,4,"/football/england/england-premier-league/")]};
  assert(removedPaths.includes("/football/japan/"));
  const fake = "/football/japan/"+removedPaths.find(p => p.startsWith("/football/japan/") && p !== "/football/japan/").split("/")[3]+"/";
  snapshot.categories[2].uri = fake;
  prepareFootball(snapshot,{});
  const left = snapshot.categories.map(c => c.uri);
  assert(left.includes("/football/england/england-premier-league/"));
  assert(!left.some(uri => removedPaths.includes(uri)));
  assert.deepEqual(snapshot.posts[0].categories.nodes.map(c => c.uri),["/football/"]);
});

test("the build stops if a covered league is on the removal list",()=>{
  const league = registry.leagues.find(l => l.name === "England Premier League");
  const snapshot = {pages:[],posts:[],categories:[cat(1,0,"/football/"),cat(2,1,"/football/england/"),cat(league.category_ids[0],2,"/football/japan/")]};
  assert.throws(()=>prepareFootball(snapshot,{}),/still covered/);
});

test("redirects never lead to a removed page, and their old addresses are gone too",()=>{
  const text = dropRemovedRedirects(redirects);
  for (const line of text.split(/\r?\n/)) {
    const [from,to] = line.trim().split(/\s+/);
    if (from?.startsWith("/football/")) assert(!removedPaths.includes(to),line);
  }
  assert(text.includes("/wp-content/*"));
  const gone = goneFootballPaths(redirects);
  assert(gone.length > removedPaths.length);
  assert(gone.includes("/football/international/fa-vase/"));
  assert(!gone.includes("/football/england/england-premier-league/"));
});

test("410 for removed pages only, and a missing list never blocks a live page",async()=>{
  let status = 200;
  const env = {ASSETS:{fetch:async()=>status === 200 ? Response.json({paths:["/football/japan/"]}) : new Response(null,{status})}};
  const run = (path, method="GET") => onRequest({request:new Request("https://x.test"+path,{method}),env,next:()=>new Response("page")});
  const fresh = (await import("../functions/[[path]].js?fresh")).onRequest;
  status = 500;
  assert.equal((await fresh({request:new Request("https://x.test/football/japan/"),env,next:()=>new Response("page")})).status,200);
  status = 200;
  assert.equal((await run("/football/japan/")).status,410);
  assert.equal((await run("/football/japan")).status,410);
  assert.equal((await run("/football/japan/","HEAD")).status,410);
  assert.equal((await run("/football/england/")).status,200);
});

test("WordPress copy no longer links to removed pages",async()=>{
  const { dropRemovedLinks } = await import("../src/lib/footballRoutes.mjs");
  const gone = new Set(["/football/a/b/","/football/a/c/"]);
  const a = (path, text) => `<a href="${path}">${text}</a>`;
  assert.equal(dropRemovedLinks(`<p>Popular pages include ${a("/football/a/b/","B")}, ${a("/football/a/","A")}, ${a("/football/a/c","C")}.</p>`,gone),
    `<p>Popular pages include ${a("/football/a/","A")}.</p>`);
  assert.equal(dropRemovedLinks(`<h2>Related football pages</h2> <p>Pages include ${a("/football/a/b/","B")}, ${a("/football/a/c/","C")}.</p><p>End</p>`,gone),"<p>End</p>");
  assert.equal(dropRemovedLinks(`<p>See ${a("https://www.oddstips.co.uk/football/a/b/","<b>B</b>")} now</p>`,gone),"<p>See <b>B</b> now</p>");
  const fine = `<p>Pages include ${a("/football/a/","A")}, ${a("/x/","X")}.</p>`;
  assert.equal(dropRemovedLinks(fine,gone),fine);
});
