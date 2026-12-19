// node scripts/restructure-football-categories.mjs [--snapshot FILE] [--output FILE]
// Only --apply writes to REST. Apply the reviewed plan in the release window.
import fs from "node:fs";
import { isDeepStrictEqual } from "node:util";

if (fs.existsSync(".env")) process.loadEnvFile();
const args = process.argv.slice(2);
const option = key => args.includes(key) ? args[args.indexOf(key) + 1] : undefined;
const file = option("--output") ?? "scripts/football-categories.json";
const apply = args.includes("--apply");
const source = option("--snapshot");
if (apply && source) throw Error("Apply requires the live category tree");
const headers = { "User-Agent": "Mozilla/5.0", "Content-Type": "application/json" };
if (process.env.WP_BASIC_AUTH_USER && process.env.WP_BASIC_AUTH_PASSWORD) {
  headers.Authorization = "Basic " + Buffer.from(process.env.WP_BASIC_AUTH_USER + ":" + process.env.WP_BASIC_AUTH_PASSWORD).toString("base64");
}
async function request(path, method = "GET", body) {
  if (method !== "GET" && !apply) throw Error("Dry run");
  const url = new URL(path, process.env.WPGRAPHQL_ENDPOINT);
  if (url.protocol !== "https:") throw Error("HTTPS required");
  const res = await fetch(url, { method, headers, redirect: "error", body: JSON.stringify(body) });
  if (!res.ok) throw Error(method + " " + path + " failed (" + res.status + ")");
  return res.json();
}
const { categories } = source ? JSON.parse(fs.readFileSync(source)) :
  await request("/wp-content/uploads/tips-snapshot.json?cb=" + Date.now());
const cats = new Map(categories.map(c => [c.databaseId, c]));
const football = categories.find(c => c.uri === "/football/");
const parents = new Map(categories.filter(c => c.parentId === football.databaseId).map(c => [c.slug, c]));
const uk = parents.get("united-kingdom");
const merges = new Map([[7321,366],[7322,1100],[7251,1211],[7274,487],[7047,1209]]);
const countries = ("albania andorra angola aruba azerbaijan barbados benin bhutan botswana burkina-faso burundi cameroon canada cayman-islands comoros congo cuba dominican-republic dominica dr-congo ethiopia faroe-islands fiji french-guiana gabon gambia georgia grenada guadeloupe honduras hong-kong iran iraq ivory-coast jamaica kosovo kyrgyzstan laos lebanon liberia liechtenstein luxembourg macau malawi maldives mauritania mauritius moldova mongolia mozambique myanmar namibia nepal nicaragua niger northern-cyprus oman pakistan palestine panama philippines puerto-rico samoa san-marino seychelles sierra-leone solomon-islands sri-lanka sudan syria taiwan tajikistan trinidad-tobago turkmenistan uzbekistan zambia zanzibar zimbabwe").split(" ");
const groups = {
  england: /^(community-shield|fa-|lancashire-|southern-league-|surrey-)/,
  ireland: /^(fai-|leinster-|republic-of-ireland-)/,
  scotland: /^scottish-/,
  india: /^(bangalore-|calcutta-)/, china: /^chinese-matches$/, taiwan: /^chinese-taipei-/,
  brazil: /^copa-do-brasil$/, peru: /^copa-peru$/, italy: /^(coppa-|viareggio-)/,
  "czech-republic": /^czech-/, macedonia: /^(fyr-|north-macedonia-)/,
  "northern-cyprus": /^ktff-/, usa: /^(mls-|usl-)/,
  "saudi-arabia": /^(prince-faisal-|saudi-)/, "saint-kitts-and-nevis": /^(saint-kitts-|st-kitts-)/,
  spain: /^spanish-/, sweden: /^swedish-/,
  afc: /^afc-(champions-|cup|womens-club)/, caf: /^caf-(champions-|confederations-|super-)/,
  concacaf: /^(cfu-club-|concacaf-(caribbean-club-|central-american-cup|champions-|league$)|leagues-cup|uncaf-interclub)/,
  conmebol: /^(conmebol-|copa-(libertadores|sudamericana)|recopa-)/, ofc: /^ofc-champions-/,
  "club-competitions": /^(arab-club-|asia-trophy|audi-cup|elite-club-|emirates-cup|fifa-(club-|intercontinental-)|international-cup-of-champions|telekom-|world-club-)/,
  esoccer: /^esoccer-/,
};
const labels = { afc:"AFC", caf:"CAF", concacaf:"CONCACAF", conmebol:"CONMEBOL", ofc:"OFC",
  esoccer:"Esoccer", "dr-congo":"DR Congo", "trinidad-tobago":"Trinidad and Tobago",
  "saint-kitts-and-nevis":"Saint Kitts and Nevis" };
const plan = { create: [], reparent: [], merge: [], fix: [], unplaced: [], strays: [], counts: {} };
function parent(slug) {
  if (!parents.has(slug)) {
    const name = labels[slug] ?? slug.split("-").map(s => s[0].toUpperCase()+s.slice(1)).join(" ");
    const uri = "/football/" + slug + "/";
    plan.create.push({ slug, name, oldUrl: null, newUrl: uri });
    parents.set(slug, { slug, uri, name });
  }
  return parents.get(slug);
}
// National team competitions are children of International, not top-level
// confederations. Only plan terms missing from the source snapshot.
const registry = JSON.parse(fs.readFileSync("engine/data/leagues.json"));
for (const league of registry.leagues.filter(l => l.category_uri)) {
  const { category_uri: newUrl, full_name: name, category_ids: [previewId] } = league;
  if (categories.some(c => c.uri === newUrl)) continue;
  const slug = newUrl.split("/").at(-2);
  if (!parents.has("international") || newUrl !== "/football/international/" + slug + "/")
    throw Error("Invalid international category " + newUrl);
  if (categories.some(c => c.slug === slug)) throw Error("Category slug already used: " + slug);
  plan.create.push({ slug, name, parent:"international", previewId, oldUrl:null, newUrl });
}
for (const id of [6683,6685,6673]) {
  const c = cats.get(id);
  if (c) plan.strays.push({ id, name:c.name, uri:c.uri });
}
if (uk) {
  plan.rename = { id:uk.databaseId, slug:"england", name:"England", oldUrl:uk.uri, newUrl:"/football/england/" };
  parents.set("england", { ...uk, slug:"england", uri:plan.rename.newUrl });
}
for (const c of categories.filter(c => c.uri.startsWith("/football/")).sort((a,b) => a.databaseId-b.databaseId)) {
  const id = c.databaseId, s = c.slug;
  const base = { id, oldUrl:c.uri };
  if (merges.has(id)) {
    const target = cats.get(merges.get(id));
    if (!target || !target.slug.startsWith(s.startsWith("scotland-") ? "scotland-" : "northern-ireland-")) throw Error("Unexpected merge " + id);
    const dest = parent(target.slug.startsWith("scotland-") ? "scotland" : "northern-ireland");
    plan.merge.push({ ...base, survivor:target.databaseId, newUrl:dest.uri+target.slug+"/" });
    continue;
  }
  if (/^(denmark|sweden)-/.test(s) && s.includes("%")) {
    const slug = s.replaceAll("a%c2%b8","o").replaceAll("a%c2%a6","ae").replaceAll("a%c2%b6","o").replaceAll("a%c2%a4","a").replace("-a-stra-","-ostra-");
    if (slug.includes("%")) throw Error("Unexpected slug " + s);
    plan.fix.push({ ...base, slug, newUrl:c.uri.replace(s,slug) });
    continue;
  }
  let dest;
  if (uk && c.parentId === uk.databaseId) dest = ["england","scotland","wales","northern-ireland"].find(k => s.startsWith(k+"-"));
  else if (c.parentId === parents.get("international")?.databaseId) {
    dest = countries.find(k => s.startsWith(k+"-")) ?? Object.keys(groups).find(k => groups[k].test(s));
    if (!dest && !/^(beach-|dubai-|friendly-match-|indoor-|other-|uk-friendlies|university-|youth-tournament|america-friendlies|europe-friendlies|friendlies$)/.test(s)) continue;
  } else if (s.startsWith("uefa-nations-league") && c.parentId === parents.get("uefa")?.databaseId) dest = "international";
  else continue;
  if (!dest) { plan.unplaced.push(base); continue; }
  plan.reparent.push({ ...base, parent:dest, newUrl:parent(dest).uri+s+"/" });
  plan.counts[dest] = (plan.counts[dest] ?? 0) + 1;
}
console.log("Create %d, reparent %d, merge %d, fix %d", plan.create.length,plan.reparent.length,plan.merge.length,plan.fix.length);
console.log("Keep under International: %d. Strays unchanged: %d. Renames: %d.",
  plan.unplaced.length, plan.strays.length, Number(Boolean(plan.rename)));
console.log(plan.counts, plan.unplaced, plan.strays);
if (!apply) {
  if (fs.existsSync(file) && JSON.parse(fs.readFileSync(file)).rename && !plan.rename)
    throw Error("Original redirects already recorded. Use --output for a post-migration audit.");
  fs.writeFileSync(file, JSON.stringify(plan,null,2)+"\n");
} else {
  if (!isDeepStrictEqual(plan,JSON.parse(fs.readFileSync(file)))) throw Error("Tree differs from reviewed plan. Review a fresh dry run.");
  const rest = (route, ...options) => request("/wp-json/wp/v2/"+route, ...options);
  const update = (id, fields) => rest("categories/"+id,"POST",fields);
  const user = await rest("users/me?context=edit");
  if (!user.capabilities?.manage_categories || !user.capabilities?.edit_others_posts) throw Error("Missing category or post permissions");
  for (const c of plan.create) {
    const parent = c.parent ? parents.get(c.parent).databaseId : football.databaseId;
    const created = await rest("categories","POST",{ name:c.name, slug:c.slug, parent });
    if (created.slug !== c.slug) throw Error("Unexpected WordPress slug " + created.slug);
    if (!c.parent) parents.set(c.slug,{databaseId:created.id});
  }
  for (const m of plan.merge) {
    // Always drain page one. Offsetting would skip posts as the set shrinks.
    const query = "posts?context=edit&status=any&per_page=100&_fields=id,categories&categories="+m.id;
    for (;;) {
      const rows = await rest(query);
      if (!rows.length) break;
      for (const row of rows) {
        const categories = [...new Set(row.categories.map(id => id === m.id ? m.survivor : id))];
        const saved = await rest("posts/"+row.id,"POST",{categories});
        if (saved.categories.includes(m.id) || !saved.categories.includes(m.survivor)) throw Error("Merge failed on post "+row.id);
      }
    }
    if ((await rest("categories/"+m.id)).count) throw Error("Category still in use");
    await rest("categories/"+m.id+"?force=true","DELETE");
  }
  for (const c of plan.reparent) if (c.parent !== "england") await update(c.id,{parent:parents.get(c.parent).databaseId});
  for (const c of plan.fix) await update(c.id,{slug:c.slug});
  if (plan.rename) await update(plan.rename.id,{name:"England",slug:"england"});
}
