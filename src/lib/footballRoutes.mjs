// Pure functions shared by Astro's build hooks, preview and the pairing audit.
const uk = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London", day:"2-digit", month:"2-digit", year:"numeric",
  hour:"2-digit", minute:"2-digit", hourCycle:"h23",
});

export function londonKickoff(iso) {
  const date = new Date(iso);
  if (!iso || !Number.isFinite(+date)) return null;
  const { day, month, year, hour, minute } = Object.fromEntries(uk.formatToParts(date).map(p => [p.type,p.value]));
  return { day: [year,month,day].join("-"), stamp:[day,month,year].join("-"), time:hour+minute };
}

export const oldTip = /^\/[^/]+-\d{2}-\d{2}-\d{4}-free-fixed-odds-tip-football-betting-prediction\/$/;
export const matchPath = /^\/[a-z0-9-]+-v-[a-z0-9-]+-football-prediction-\d{2}-\d{2}-\d{4}(?:-\d{4})?\/$/;
function slug(name) {
  return name.toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"").replaceAll("ø","o")
    .replaceAll("ł","l").replaceAll("ß","ss").replaceAll("æ","ae").replace(/['’]/g,"")
    .replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
}

export function assignPaths(fixtures, reserved = []) {
  const blocked = new Set(reserved.map(s => s.toLowerCase()));
  const taken = new Set();
  const paths = new Map();
  for (const f of [...fixtures].sort((a,b) => Date.parse(a.kickoff)-Date.parse(b.kickoff))) {
    if (!f.stat_pack || paths.has(f.match_id)) continue;
    const { stamp,time } = londonKickoff(f.kickoff);
    const base = slug(f.home)+"-v-"+slug(f.away)+"-football-prediction-"+stamp;
    const name = taken.has(base) ? base+"-"+time : base;
    const path = "/"+name+"/";
    if (!slug(f.home) || !slug(f.away) || !matchPath.test(path) || blocked.has(name) || taken.has(name)) throw Error("Conflicting match URL " + path);
    taken.add(name);
    paths.set(f.match_id,path);
  }
  return paths;
}

export const aliases = {"spurs":"tottenham-hotspur","man-utd":"manchester-united"};
function team(name) {
  const key = slug(name.replace(/&amp;/g,"&").replace(/&#(?:8217|39);/g,"'"));
  return Object.hasOwn(aliases,key) ? aliases[key] : key;
}
function key(day,home,away) {
  return [day,team(home),team(away)].join("|");
}

export function pairPosts(snapshot, fixtures, registry, previous = {}) {
  const paths = assignPaths(fixtures, [...snapshot.pages,...snapshot.posts].map(p => p.slug));
  const targets = new Set(paths.values());
  const pairs = { ...previous };
  for (const [from,to] of Object.entries(pairs)) {
    if (!oldTip.test(from) || !targets.has(to)) throw Error("Missing or invalid permanent pairing " + from + " -> " + to);
  }
  const leagues = new Map(registry.leagues.map(l => [l.name,categoryIds(l, snapshot.categories)]));
  // The audit includes secondary paul365 categories too. These do not
  // influence the exact date/team pairing or replace canonical league IDs.
  const covered = new Set([...leagues.values()].flat());
  const rules = new Map((registry.tierRules ?? []).map(r => [r.name,r.categories]));
  const secondary = new Map([["morocco-gnf-1","Morocco Botola Pro"],
    ["south-africa-premier","South Africa Premier Soccer League"]]);
  for (const [name,slugs] of rules) {
    if (leagues.has(name)) for (const slug of slugs) secondary.set(slug,name);
  }
  for (const c of snapshot.categories ?? []) {
    const name = secondary.get(c.slug);
    if (!c.uri.startsWith("/football/") || !leagues.has(name)) continue;
    leagues.set(name,[...new Set([...leagues.get(name),c.databaseId])]);
    covered.add(c.databaseId);
  }
  const candidates = new Map(), dates = new Set(), leagueDays = new Set();
  for (const f of fixtures) {
    const {day} = londonKickoff(f.kickoff);
    const k = key(day,f.home,f.away);
    const ids = leagues.get(f.competition) ?? leagues.get("International "+f.competition) ?? [];
    dates.add(day);
    for (const id of ids) leagueDays.add(day+"|"+id);
    const matches = candidates.get(k) ?? new Map();
    if (!matches.has(f.match_id) || f.stat_pack) matches.set(f.match_id,f);
    candidates.set(k,matches);
  }
  const audit = [];
  for (const p of snapshot.posts) {
    const nodes = p.categories?.nodes?.filter(c => c.uri?.startsWith("/football/")) ?? [];
    if (!nodes.length || !oldTip.test(p.uri)) continue;
    const day = londonKickoff(p.eventStart)?.day;
    const teams = p.title.match(/^(.+?)\s+v(?:s\.?)?\s+(.+?)\s+(?:[–—-]|&ndash;|&#8211;)\s+\d{2}-\d{2}-\d{4}\b/i);
    const found = teams && team(teams[1]) && team(teams[2]) && day ? candidates.get(key(day,teams[1],teams[2])) : null;
    let reason;
    if (pairs[p.uri]) reason = "paired";
    else if (!day) reason = "missing kickoff";
    else if (!teams) reason = "unclear teams";
    else if (!dates.has(day)) reason = "outside engine dates";
    else if (!found) reason = nodes.some(n => leagueDays.has(day+"|"+n.databaseId)) ? "no exact team pair" : "no league fixtures that day";
    else if (found.size !== 1) reason = "ambiguous fixture";
    else {
      const f = found.values().next().value;
      if (!f.stat_pack) reason = "no engine page";
      else {
        pairs[p.uri] = paths.get(f.match_id);
        reason = "paired";
      }
    }
    if (reason === "paired" || nodes.some(n => covered.has(n.databaseId))) {
      audit.push({day:day ?? "unknown",post:p.uri,reason,target:pairs[p.uri]});
    }
  }
  return { pairs, audit };
}

// WordPress assigns the real term ID at creation. Resolve the exact path
// from the same snapshot used for rendering, pairing and sitemap decisions.
export function categoryIds(league, categories) {
  if (league.category_uri) {
    const term = categories?.find(c => c.uri === league.category_uri);
    if (term) return [term.databaseId];
  }
  return league.category_ids;
}

export function projectCategories(snapshot, plan) {
  const categories = snapshot.categories;
  const byId = new Map(categories.map(c => [c.databaseId,c]));
  const root = categories.find(c => c.uri === "/football/");
  if (!root) return;
  const parents = new Map(categories.filter(c => c.parentId === root.databaseId).map(c => [c.slug,c]));
  // Preview exactly the reviewed move on a pre-release snapshot. Real IDs
  // and names take precedence as soon as WordPress has been migrated.
  if (plan.rename && byId.get(plan.rename.id)?.uri === plan.rename.oldUrl) {
    const c = byId.get(plan.rename.id);
    Object.assign(c,{slug:plan.rename.slug,name:plan.rename.name,uri:plan.rename.newUrl});
    parents.set(c.slug,c);
  }
  for (const item of plan.create) {
    const parent = item.parent ? parents.get(item.parent) : root;
    if (!parent || categories.some(c => c.uri === item.newUrl)) continue;
    const c = { databaseId:item.previewId ?? -categories.length-1, id:"preview-"+item.slug, slug:item.slug,
      parentId:parent.databaseId, name:item.name, uri:item.newUrl, count:0, seo:{} };
    categories.push(c);
    if (!item.parent) parents.set(c.slug,c);
  }
  for (const move of [...plan.reparent,...plan.fix]) {
    const c = byId.get(move.id);
    if (!c || c.uri !== move.oldUrl) continue;
    c.uri = move.newUrl;
    if (move.parent) c.parentId = parents.get(move.parent).databaseId;
    if (move.slug) c.slug = move.slug;
  }
  const merged = new Map(plan.merge.map(m => [m.id,m.survivor]));
  snapshot.categories = categories.filter(c => !merged.has(c.databaseId));
  for (const post of snapshot.posts) {
    for (const node of post.categories?.nodes ?? []) {
      const c = byId.get(merged.get(node.databaseId) ?? node.databaseId);
      if (c?.uri.startsWith("/football/")) {
        const {id,databaseId,slug,name,uri} = c;
        Object.assign(node,{id,databaseId,slug,name,uri});
      }
    }
  }
}

export function categoryRedirects(plan) {
  return Object.fromEntries([plan.rename,...plan.reparent,...plan.merge,...plan.fix].filter(Boolean).map(m => [m.oldUrl,m.newUrl]));
}
