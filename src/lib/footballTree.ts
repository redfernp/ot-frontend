import { categoryIds } from "./footballRoutes.mjs";
import { leagueTier, matchTier } from "./footballTiers";
import { postToWp, type WpPost } from "./graphql";
import { loadSnapshot, type Snapshot, type SnapshotCategory } from "./snapshot";
import { matchSlug, statPackFixtures, type Fixture } from "./engineTips";
import { addDays, londonDateKey, londonTodayIso } from "./footballHub";
import registry from "../../engine/data/leagues.json";

type Crumb = {label:string; href?:string};
const adjectives: Record<string,string> = {
  england:"English", scotland:"Scottish", wales:"Welsh", "northern-ireland":"Northern Irish", ireland:"Irish",
  algeria:"Algerian", argentina:"Argentinian", armenia:"Armenian", australia:"Australian", austria:"Austrian",
  bahrain:"Bahraini", bangladesh:"Bangladeshi", belarus:"Belarusian", belgium:"Belgian", bolivia:"Bolivian",
  "bosnia-herzegovina":"Bosnian", brazil:"Brazilian", bulgaria:"Bulgarian", cambodia:"Cambodian", chile:"Chilean",
  china:"Chinese", colombia:"Colombian", "costa-rica":"Costa Rican", croatia:"Croatian", cyprus:"Cypriot",
  "czech-republic":"Czech", denmark:"Danish", ecuador:"Ecuadorian", egypt:"Egyptian", "el-salvador":"Salvadoran",
  estonia:"Estonian", finland:"Finnish", france:"French", germany:"German", ghana:"Ghanaian", greece:"Greek",
  guatemala:"Guatemalan", haiti:"Haitian", holland:"Dutch", hungary:"Hungarian", iceland:"Icelandic", india:"Indian",
  indonesia:"Indonesian", israel:"Israeli", italy:"Italian", japan:"Japanese", jordan:"Jordanian", kazakhstan:"Kazakh",
  kenya:"Kenyan", kuwait:"Kuwaiti", latvia:"Latvian", lithuania:"Lithuanian", macedonia:"North Macedonian",
  malaysia:"Malaysian", mali:"Malian", malta:"Maltese", mexico:"Mexican", montenegro:"Montenegrin", morocco:"Moroccan",
  nigeria:"Nigerian", norway:"Norwegian", paraguay:"Paraguayan", peru:"Peruvian", poland:"Polish", portugal:"Portuguese",
  qatar:"Qatari", romania:"Romanian", russia:"Russian", rwanda:"Rwandan", "saudi-arabia":"Saudi Arabian",
  senegal:"Senegalese", serbia:"Serbian", singapore:"Singaporean", slovakia:"Slovak", slovenia:"Slovenian",
  "south-africa":"South African", "south-korea":"South Korean", spain:"Spanish", sweden:"Swedish", switzerland:"Swiss",
  tanzania:"Tanzanian", thailand:"Thai", tunisia:"Tunisian", turkey:"Turkish", uganda:"Ugandan", ukraine:"Ukrainian",
  uruguay:"Uruguayan", usa:"American", venezuela:"Venezuelan", vietnam:"Vietnamese", albania:"Albanian",
  andorra:"Andorran", angola:"Angolan", azerbaijan:"Azerbaijani", benin:"Beninese", bhutan:"Bhutanese",
  "burkina-faso":"Burkinabe", burundi:"Burundian", cameroon:"Cameroonian", canada:"Canadian", cuba:"Cuban",
  ethiopia:"Ethiopian", "faroe-islands":"Faroese", fiji:"Fijian", gabon:"Gabonese", gambia:"Gambian", georgia:"Georgian",
  honduras:"Honduran", iran:"Iranian", iraq:"Iraqi", "ivory-coast":"Ivorian", jamaica:"Jamaican", kosovo:"Kosovan",
  lebanon:"Lebanese", liberia:"Liberian", malawi:"Malawian", maldives:"Maldivian", mauritania:"Mauritanian",
  mauritius:"Mauritian", moldova:"Moldovan", mongolia:"Mongolian", mozambique:"Mozambican", namibia:"Namibian",
  nepal:"Nepalese", nicaragua:"Nicaraguan", niger:"Nigerien", oman:"Omani", pakistan:"Pakistani", palestine:"Palestinian",
  panama:"Panamanian", philippines:"Philippine", "puerto-rico":"Puerto Rican", "sierra-leone":"Sierra Leonean",
  barbados:"Barbadian", "dominican-republic":"Dominican", "trinidad-tobago":"Trinidadian and Tobagonian",
  uzbekistan:"Uzbek", dominica:"Dominican", tajikistan:"Tajik", kyrgyzstan:"Kyrgyz", "san-marino":"Sammarinese",
  "northern-cyprus":"Northern Cypriot", congo:"Congolese", "dr-congo":"DR Congolese", "french-guiana":"French Guianese",
  laos:"Lao", grenada:"Grenadian", aruba:"Aruban", turkmenistan:"Turkmen", "cayman-islands":"Caymanian",
  samoa:"Samoan", comoros:"Comorian", seychelles:"Seychellois", zanzibar:"Zanzibari", uae:"Emirati",
  "sri-lanka":"Sri Lankan", sudan:"Sudanese", syria:"Syrian", taiwan:"Taiwanese", zambia:"Zambian", zimbabwe:"Zimbabwean",
};

const leagues = new Map(registry.leagues.map(l => [l.name,l]));
function fixtureCategories(fx: Fixture, snapshot: Snapshot | null): number[] {
  const league = leagues.get(fx.competition) ?? leagues.get("International "+fx.competition);
  return league ? categoryIds(league, snapshot?.categories) : [];
}

const wpNames = new Map(Object.entries(registry.wpOnly).map(([slug, c]) => [slug, c.full_name]));
const names = new Map<number,string>();
for (const league of registry.leagues) {
  for (const id of league.category_ids) names.set(id,league.full_name);
}
// The same WP category can hold several World Cup editions.
export function fullName(fx: Fixture) {
  return registry.leagues.find(l => l.name === fx.competition || l.name === "International "+fx.competition)?.full_name ?? fx.competition;
}

function leagueName(c:SnapshotCategory, parent:SnapshotCategory) {
  const name = names.get(c.databaseId) ?? registry.leagues.find(l => l.category_uri === c.uri)?.full_name
    ?? wpNames.get(c.slug);
  if (name) return name;
  const adjective = adjectives[parent.slug];
  if (!adjective || c.name.startsWith(adjective+" ") || /^(League of Ireland|UEFA |FIFA |AFC |CAF |CONCACAF )/.test(c.name)) return c.name;
  const suffix = c.name.startsWith(parent.name+" ") ? c.name.slice(parent.name.length+1) : c.name;
  return adjective+" "+suffix;
}

// Both the visible trail and BreadcrumbList consume this list.
export async function footballTrail(uri?:string, last?:string): Promise<Crumb[]> {
  const categories = (await loadSnapshot())?.categories ?? [];
  let node = categories.find(c => c.uri === uri);
  const chain: SnapshotCategory[] = [];
  while (node && node.uri.startsWith("/football/")) {
    chain.unshift(node);
    const parentId = node.parentId;
    node = categories.find(c => c.databaseId === parentId);
  }
  const crumbs: Crumb[] = [{label:"Home",href:"/"}];
  if (!chain.length) crumbs.push({label:"Football",href:"/football/"});
  for (const [i,c] of chain.entries()) {
    const label = i > 1 ? leagueName(c,chain[i-1]) : c.name;
    crumbs.push({label,href:c.uri});
  }
  if (last) crumbs.push({label:last});
  else delete crumbs[crumbs.length-1].href;
  return crumbs;
}

function leagueId(fx: Fixture, snapshot: Snapshot | null) {
  const ids = fixtureCategories(fx,snapshot);
  if (ids.length <= 1) return ids[0];
  // Don't list one game in both Apertura and Clausura. Use the phase
  // supplied by a confidently paired post, otherwise link the country.
  const path = "/"+matchSlug(fx)+"/";
  const post = snapshot?.posts.find(p => p.redirectTo === path);
  return post?.categories.nodes.find(c => ids.includes(c.databaseId))?.databaseId;
}

export async function matchTrail(fx: Fixture) {
  const snapshot = await loadSnapshot();
  const ids = fixtureCategories(fx,snapshot);
  const id = leagueId(fx,snapshot);
  const category = snapshot?.categories.find(c => c.databaseId === id);
  const parent = fx.international ? "international" : snapshot?.categories.find(c => ids.includes(c.databaseId))?.uri.split("/")[2];
  const trail = await footballTrail(category?.uri ?? "/football/"+parent+"/",fx.home+" v "+fx.away);
  if (!category) trail.splice(-1,0,{label:fullName(fx)});
  else trail[trail.length-2].label = fullName(fx);
  return trail;
}

export type FootballRow = {post: WpPost; day:string; fx?: Fixture};
type Group = {order:number; name:string; uri:string; tier:number; rows:FootballRow[]};
let index: Map<number,Group> | undefined;

function week(snapshot:Snapshot) {
  if (index) return index;
  const groups = new Map<number,Group>();
  const parents = new Map(snapshot.categories.map(c => [c.databaseId,c]));
  const tiers = new Map<number,number>();
  for (const league of registry.leagues) {
    for (const id of categoryIds(league, snapshot.categories)) tiers.set(id, league.tier);
  }
  const today = londonTodayIso(), end = addDays(today,7);
  for (const c of snapshot.categories) {
    const parent = parents.get(c.parentId);
    if (!parent || !/^\/football\/[^/]+\/[^/]+\/$/.test(c.uri)) continue;
    const tier = tiers.get(c.databaseId)
      ?? leagueTier({categories:{nodes:[c]}});
    const rank = registry.tierRules.findIndex(rule => rule.categories.includes(c.slug));
    groups.set(c.databaseId,{name:leagueName(c,parent),uri:c.uri,tier,order:rank < 0 ? Infinity : rank,rows:[]});
  }
  const byUrl = new Map<string,FootballRow>();
  const seen = new Set<string>();
  function add(id:number | undefined, row:FootballRow) {
    const group = id && groups.get(id);
    if (!group || row.day < today || row.day >= end) return;
    const key = id+"|"+row.post.uri;
    if (seen.has(key)) return;
    seen.add(key);
    group.rows.push(row);
    if (row.fx) group.tier = Math.min(group.tier,matchTier(row.fx));
  }
  for (const fx of statPackFixtures()) {
    const day = londonDateKey(new Date(fx.kickoff));
    if (day < today || day >= end) continue;
    const slug = matchSlug(fx), uri = "/"+slug+"/";
    const row = {fx,day,post:{id:slug,slug,uri,title:fx.home+" v "+fx.away,eventStart:fx.kickoff}};
    byUrl.set(uri,row);
    add(leagueId(fx,snapshot),row);
  }
  for (const post of snapshot.posts) {
    if (!post.eventStart || !Number.isFinite(Date.parse(post.eventStart))) continue;
    const day = londonDateKey(new Date(post.eventStart));
    if (day < today || day >= end) continue;
    const row = post.redirectTo ? byUrl.get(post.redirectTo) : {day,post:postToWp(post)};
    if (!row) continue;
    for (const c of post.categories.nodes) add(c.databaseId,row);
  }
  for (const g of groups.values()) g.rows.sort((a,b) => Date.parse(a.post.eventStart!)-Date.parse(b.post.eventStart!));
  return index = groups;
}

export async function footballCategory(uri?:string) {
  if (!uri?.startsWith("/football/")) return null;
  const snapshot = await loadSnapshot();
  const category = snapshot?.categories.find(c => c.uri === uri);
  if (!snapshot || !category) return null;
  const crumbs = await footballTrail(uri);
  const league = crumbs.length >= 4;
  const name = crumbs[crumbs.length-1].label;
  const heading = league ? name+" Predictions & Betting Tips" :
    (adjectives[category.slug] ?? name)+" Football Betting Tips";
  const groups = week(snapshot);
  const rows = groups.get(category.databaseId)?.rows ?? [];
  const children = league ? [] : snapshot.categories.filter(c => c.parentId === category.databaseId)
    .flatMap(c => groups.get(c.databaseId) ?? [])
    .sort((a,b) => a.tier-b.tier || a.order-b.order || a.name.localeCompare(b.name));
  const visible = league ? rows : children.flatMap(group => group.rows.slice(0,2));
  return { id:category.databaseId, slug:category.slug, crumbs, league, name, heading, rows, children, posts:visible.map(row => row.post),
    title:heading+(league ? "" : " & Predictions")+" | OddsTips" };
}

// Internal links for a match page: up the tree (league, country, football),
// the country's other leagues we cover, and the league's next matches.
export type HubLink = {label:string; href:string};
export type MatchLink = {href:string; fixture:string; kickoff:string};
export async function matchLinks(fx: Fixture): Promise<{
  up: HubLink[]; siblings: HubLink[]; more: MatchLink[]; league: string; country?: string; leagueHref?: string;
}> {
  const snapshot = await loadSnapshot();
  const categories = snapshot?.categories ?? [];
  const league = categories.find(c => c.databaseId === leagueId(fx, snapshot));
  const ids = fixtureCategories(fx, snapshot);
  const country = league
    ? categories.find(c => c.databaseId === league.parentId)
    : categories.find(c => c.databaseId === categories.find(x => ids.includes(x.databaseId))?.parentId)
      ?? (fx.international ? categories.find(c => c.uri === "/football/international/") : undefined);
  const name = fullName(fx);
  const up: HubLink[] = [];
  if (league) up.push({label: name+" tips", href: league.uri});
  if (country?.uri.startsWith("/football/")) up.push({label: country.name+" football tips", href: country.uri});
  up.push({label: "All football tips", href: "/football/"});

  // Siblings: leagues in the same country that we cover (in the registry).
  const covered = new Map<string, number>();
  for (const l of registry.leagues) {
    for (const id of categoryIds(l, categories)) {
      const c = categories.find(x => x.databaseId === id);
      if (c) covered.set(c.uri, Math.min(covered.get(c.uri) ?? 9, l.tier ?? 9));
    }
  }
  const siblings = country ? categories
    .filter(c => c.parentId === country.databaseId && c.databaseId !== league?.databaseId
      && /^\/football\/[^/]+\/[^/]+\/$/.test(c.uri) && covered.has(c.uri))
    .map(c => ({c, tier: covered.get(c.uri)!, label: leagueName(c, country)}))
    .sort((a, b) => a.tier - b.tier || a.label.localeCompare(b.label))
    .slice(0, 8)
    .map(({c, label}) => ({label: label+" tips", href: c.uri})) : [];

  // The league's other matches: upcoming first, else the latest played.
  const now = Date.now()/1000 - 2*3600;
  const same = statPackFixtures().filter(f => f.competition === fx.competition && f.match_id !== fx.match_id);
  const next = same.filter(f => f.kickoff_unix >= now).sort((a, b) => a.kickoff_unix - b.kickoff_unix);
  const pick = (next.length >= 4 ? next : [...next, ...same.filter(f => f.kickoff_unix < now)
    .sort((a, b) => b.kickoff_unix - a.kickoff_unix)]).slice(0, 8);
  const more = pick.map(f => ({
    href: "/"+matchSlug(f)+"/",
    fixture: f.home+" v "+f.away,
    kickoff: new Date(f.kickoff).toLocaleString("en-GB", {weekday:"short", day:"numeric", month:"short",
      hour:"2-digit", minute:"2-digit", timeZone:"Europe/London"}),
  }));
  return {up, siblings, more, league: name, country: country?.name, leagueHref: league?.uri};
}
