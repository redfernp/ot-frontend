import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assignPaths, categoryIds, categoryRedirects, londonKickoff, pairPosts, projectCategories, oldTip, matchPath } from "../src/lib/footballRoutes.mjs";

const read = file => JSON.parse(fs.readFileSync(file,"utf8"));
const archive = "engine/data/football-pairs.json";
const plan = read("scripts/football-categories.json");
export const moves = categoryRedirects(plan);
export const removedPaths = read("scripts/removed-football-categories.json").paths;
const removed = new Set(removedPaths);

// Addresses that answer 410: the removed pages, plus older addresses whose
// redirect would only have led to one of them.
export function goneFootballPaths(redirectText) {
  const gone = new Set(removedPaths);
  const redirects = [...Object.entries(moves),
    ...[...redirectText.matchAll(/^(\/football\/[^\s*]+)[ \t]+(\/football\/[^\s*]+\/)[ \t]+301(?=\s|$)/gm)].map(m => [m[1],m[2]])];
  for (const [from,to] of redirects) if (removed.has(to)) gone.add(from.endsWith("/") ? from : from+"/");
  return [...gone].sort();
}

// Drop those redirects, so nothing is sent on to a missing page.
export function dropRemovedRedirects(text) {
  return text.split("\n").filter(line => {
    const [from,to,status] = line.trim().split(/\s+/);
    return !(from?.startsWith("/football/") && status === "301" && (removed.has(to) || removed.has(from)));
  }).join("\n");
}

// Run after pairing, which still uses the old categories.
function dropRemoved(snapshot, registry) {
  const root = snapshot.categories.find(c => c.uri === "/football/");
  if (!root) return;
  const ids = new Set(snapshot.categories.filter(c => removed.has(c.uri)).map(c => c.databaseId));
  for (const league of registry.leagues) {
    if (categoryIds(league,snapshot.categories).some(id => ids.has(id))) throw Error("Removed category is still covered: "+league.name);
  }
  const orphan = snapshot.categories.find(c => ids.has(c.parentId) && !ids.has(c.databaseId));
  if (orphan) throw Error("Kept category has a removed parent: "+orphan.uri);
  snapshot.categories = snapshot.categories.filter(c => !ids.has(c.databaseId));
  const {id,databaseId,slug,name,uri} = root;
  for (const post of snapshot.posts) {
    const nodes = post.categories?.nodes;
    if (!nodes?.some(c => ids.has(c.databaseId))) continue;
    post.categories.nodes = nodes.filter(c => !ids.has(c.databaseId));
    if (!post.categories.nodes.some(c => c.uri?.startsWith("/football/"))) post.categories.nodes.push({id,databaseId,slug,name,uri});
  }
}

// Resolve against the actual static output. A reviewed move may be absent
// from the snapshot, even when its new country archive has been built.
export function builtCategoryMoves(outDir, planned = moves) {
  const resolved = new Map();
  function built(uri) {
    if (resolved.has(uri)) return resolved.get(uri);
    if (!uri.startsWith("/football/")) throw Error("Invalid football destination: " + uri);
    const file = path.join(outDir, uri, "index.html");
    if (fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      resolved.set(uri, uri);
      return uri;
    }
    if (uri === "/football/") throw Error("Missing football hub: " + file);
    const parent = uri.slice(0, uri.lastIndexOf("/", uri.length - 2) + 1);
    const target = built(parent);
    resolved.set(uri, target);
    return target;
  }
  return Object.entries(planned).map(([from, to]) => {
    const target = built(to);
    if (Object.hasOwn(planned, target)) throw Error("Chained football redirect: " + target);
    return [from, target];
  });
}

// Include older category moves in public/_redirects as well as the new plan.
// Leave wildcard rules, proxies and non-category redirects intact.
export function resolveCategoryRedirects(outDir, text, logger) {
  const pattern = /^(\/football\/[^\s*]+)[ \t]+(\/football\/[^\s*]+\/)[ \t]+301(?=\s|$)/gm;
  const planned = Object.fromEntries([...text.matchAll(pattern)].map(([,from,to]) => [from,to]));
  const resolved = new Map(builtCategoryMoves(outDir, planned));
  logger.info("[redirects] Checked " + resolved.size + " football category moves.");
  return text.replace(pattern, (line, from, to) => {
    const target = resolved.get(from);
    if (target === to) return line;
    logger.warn("[redirects] Missing " + to + ", redirecting " + from + " to " + target);
    return from + " " + target + " 301";
  });
}

// Pages builds have ephemeral checkouts. Carry forward the last deployment
// between engine runs. The daily workflow also checkpoints it into Git.
export async function priorPairs(live) {
  const pairs = read(archive);
  if (!live) return pairs;
  const response = await fetch("https://www.oddstips.co.uk/_gone/football-pairs.json?cb="+Date.now(),
    { signal: AbortSignal.timeout(30000), redirect:"error" });
  if (response.status === 404) return pairs; // first deployment
  if (!response.ok) throw Error("Previous pair archive unavailable: "+response.status);
  const deployed = await response.json();
  if (!deployed || Array.isArray(deployed) || typeof deployed !== "object") throw Error("Invalid previous map");
  for (const [from,to] of Object.entries(deployed)) {
    if (!oldTip.test(from) || !matchPath.test(to) || (pairs[from] && pairs[from] !== to))
      throw Error("Unsafe or conflicting redirect " + from);
    pairs[from] = to;
  }
  return pairs;
}

function readFixtures(data) {
  const dir = path.join(data,"fixtures");
  return fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()
    .flatMap(file => read(path.join(dir,file)).fixtures);
}

export function prepareFootball(snapshot, previous, data = "engine/data") {
  const fixtures = readFixtures(data);
  const registry = read("engine/data/leagues.json");
  projectCategories(snapshot,plan);
  const result = pairPosts(snapshot,fixtures,registry,previous);
  // Keep empty leagues that are present in the snapshot out of the sitemap.
  const today = londonKickoff(new Date()).day;
  const end = new Date(Date.parse(today)+7*86400000).toISOString().slice(0,10);
  const inWeek = date => {
    const day = londonKickoff(date)?.day;
    return day >= today && day < end;
  };
  const populated = new Set();
  for (const post of snapshot.posts) {
    if (inWeek(post.eventStart)) {
      for (const c of post.categories.nodes) populated.add(c.databaseId);
    }
  }
  const ids = new Map(registry.leagues.map(l => [l.name,categoryIds(l, snapshot.categories)]));
  for (const f of fixtures) {
    if (!f.stat_pack || !inWeek(f.kickoff)) continue;
    const categories = ids.get(f.competition) ?? ids.get("International "+f.competition) ?? [];
    // A phase-specific category requires a matching post, counted above.
    if (categories.length === 1) populated.add(categories[0]);
  }
  for (const c of snapshot.categories) {
    if (/^\/football\/[^/]+\/[^/]+\/$/.test(c.uri) && !populated.has(c.databaseId))
      c.seo = {...c.seo, noindex:true};
  }
  dropRemoved(snapshot,registry);
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "--checkpoint") {
    const merged = await priorPairs(true);
    const targets = new Set(Object.values(merged));
    const ids = [...assignPaths(readFixtures("engine/data"))]
      .filter(([,url]) => targets.has(url)).map(([id]) => id).sort((a,b) => a-b);
    if (ids.length !== targets.size) throw Error("A published match destination is missing");
    fs.writeFileSync("engine/data/paired-match-ids.json",JSON.stringify(ids)+"\n");
    fs.writeFileSync(archive,JSON.stringify(merged,null,2)+"\n");
  } else {
    const [snapshot,report,data] = process.argv.slice(2);
    const {pairs,audit} = prepareFootball(read(snapshot),read(archive),data);
    fs.writeFileSync(report,JSON.stringify(audit,null,2)+"\n");
    console.log(Object.keys(pairs).length+" redirects");
  }
}
