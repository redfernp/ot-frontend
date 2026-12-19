import { loadSnapshot, type Snapshot, type SnapshotCategory } from "./snapshot";
import { matchSlug, statPackFixtures, type Fixture } from "./engineTips";
import { londonDateKey, londonTodayIso } from "./footballHub";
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

const leagues = new Map(registry.leagues.map(l => [l.name,l.category_ids]));
function fixtureCategories(fx: Fixture) {
  return leagues.get(fx.competition) ?? leagues.get("International "+fx.competition) ?? [];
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
    const prefix = i > 1 ? chain[i-1].name+" " : "";
    const label = prefix && c.name.startsWith(prefix) ? c.name.slice(prefix.length) : c.name;
    crumbs.push({label,href:c.uri});
  }
  if (last) crumbs.push({label:last});
  else delete crumbs[crumbs.length-1].href;
  return crumbs;
}

function leagueId(fx: Fixture, snapshot: Snapshot | null) {
  const ids = fixtureCategories(fx);
  if (ids.length <= 1) return ids[0];
  // Don't list one game in both Apertura and Clausura. Use the phase
  // supplied by a confidently paired post, otherwise link the country.
  const path = "/"+matchSlug(fx)+"/";
  const post = snapshot?.posts.find(p => p.redirectTo === path);
  return post?.categories.nodes.find(c => ids.includes(c.databaseId))?.databaseId;
}

export async function matchTrail(fx: Fixture) {
  const snapshot = await loadSnapshot();
  const ids = fixtureCategories(fx);
  const id = leagueId(fx,snapshot);
  const category = snapshot?.categories.find(c => c.databaseId === id);
  const parent = fx.international ? "international" : snapshot?.categories.find(c => ids.includes(c.databaseId))?.uri.split("/")[2];
  const trail = await footballTrail(category?.uri ?? "/football/"+parent+"/",fx.home+" v "+fx.away);
  if (!category) trail.splice(-1,0,{label:fx.competition});
  return trail;
}

export async function footballCategory(uri?:string) {
  if (!uri?.startsWith("/football/")) return null;
  const crumbs = await footballTrail(uri);
  const snapshot = await loadSnapshot();
  const category = snapshot?.categories.find(c => c.uri === uri);
  if (!category) return null;
  const league = crumbs.length >= 4;
  const name = crumbs[crumbs.length-1].label;
  const heading = league ? name+" Predictions & Betting Tips" :
    (adjectives[category.slug] ?? name)+" Football Betting Tips";
  const today = londonTodayIso();
  const upcoming = league ? statPackFixtures().filter(f => fixtureCategories(f).includes(category.databaseId)
    && londonDateKey(new Date(f.kickoff)) >= today && leagueId(f,snapshot) === category.databaseId).sort((a,b) => a.kickoff_unix-b.kickoff_unix) : [];
  return { crumbs, league, heading, upcoming, title:heading+(league ? "" : " & Predictions")+" | OddsTips" };
}
