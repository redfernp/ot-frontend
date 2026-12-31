// Oddstips offer ladder: the Top 3 offers with every other partner offer under "View all".
// Placed below the main content on match tip pages (after the tipster's read) and on the
// football tips pages (just above "Previous tips"), so the content Google ranks comes first.
//
// Offer copy (headline, terms, link) comes from bookmakers.ts, so terms stay in one place.
// LADDER_ORDER sets the ranking. Betfred is pinned at #1; reorder the rest by hand.
// Pricedup is held at #4 until their partner fee is paid (Paul, 1 Dec 2026): do not move it
// up on clicks. Once paid it goes to #3 for a week, then reorder by clicks as usual.
// Betway is held last until they reply to Paul (31 Dec 2026): do not move it up on clicks.
// Every offer shows its full terms (UK ad rules: significant terms must be visible).
import { bookmakers } from "@/lib/bookmakers";

const PINNED_FIRST = "betfred";
export const LADDER_ORDER = ["betfred", "quinnbet", "spreadex", "pricedup", "betwright", "netbet", "10bet", "betway"];

// Logo files and the colour of the box behind each one. The box colour matches the logo
// artwork itself (not the brand colour) so there is no visible frame or colour seam.
// "fill" logos are full banners with their own background and fill the box edge to edge.
const LOGOS: Record<string, { src: string; bg: string; fill?: boolean }> = {
  betfred: { src: "/partner-logos/betfred.png", bg: "#0e488f", fill: true },
  betway: { src: "/partner-logos/betway.png", bg: "#000000", fill: true },
  quinnbet: { src: "https://www.everytip.co.uk/wp-content/uploads/2024/09/quinnbet-logo-328.png", bg: "#103b7a" },
  spreadex: { src: "/partner-logos/spreadex.png", bg: "#111111" },
  betwright: { src: "https://www.everytip.co.uk/wp-content/uploads/2025/04/betwright-logo-light-400px.png", bg: "#18224a" },
  netbet: { src: "/partner-logos/netbet.png", bg: "#ffffff" },
  "10bet": { src: "/partner-logos/10bet.png", bg: "#08437f", fill: true },
  pricedup: { src: "/partner-logos/pricedup.svg", bg: "#F2C300" },
};

const logoStyle = (key: string) => (LOGOS[key] ? `;--ladder-logo-bg:${LOGOS[key].bg}` : "");
const logoImg = (key: string, alt: string) => {
  const logo = LOGOS[key];
  if (!logo) return `<b>${alt}</b>`;
  return `<img src="${logo.src}" alt="${alt}"${logo.fill ? ` class="is-fill"` : ""} loading="lazy" width="138" height="40">`;
};

const escape = (value: string | undefined) =>
  String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function ladderOffers() {
  const keys = [PINNED_FIRST, ...LADDER_ORDER.filter((key) => key !== PINNED_FIRST)];
  return keys
    .map((key) => ({ key, bookie: bookmakers[key] }))
    .filter(({ bookie }) => bookie?.bonus?.headline && bookie.bonus.terms && bookie.offerHref);
}

type LadderOptions = {
  heading?: string;
  // Prefix for data-affiliate-location, so GA4 tells the placements apart (…_top / …_more).
  location: string;
  count?: number;
  // rel for the /go/ links. Football match pages pass "nofollow" only.
  rel?: string;
  // Section id plus an id per row (offer-<key>), so brand-only placements can link down to
  // the full offer. Only use on pages that render one ladder.
  id?: string;
};

type LadderOffer = ReturnType<typeof ladderOffers>[number];

const DEFAULT_REL = "nofollow sponsored";

function ladderRow({ key, bookie }: LadderOffer, rank: number | string, location: string, headline = bookie.bonus.headline, rel = DEFAULT_REL, rowId = "") {
  return `<li class="ot-ladder__row"${rowId ? ` id="${escape(rowId)}"` : ""} style="--ladder-brand:${escape(bookie.color)}${bookie.ink ? `;--ladder-ink:${escape(bookie.ink)}` : ""}${logoStyle(key)}">`
    + `<span class="ot-ladder__rank">${escape(String(rank))}</span>`
    + `<span class="ot-ladder__logo">${logoImg(key, escape(bookie.brand))}</span>`
    + `<div class="ot-ladder__copy"><h3>${escape(headline)}</h3><p>#Ad - ${escape(bookie.bonus.terms)}</p></div>`
    + `<a class="ot-ladder__cta" href="${escape(bookie.offerHref)}" rel="${escape(rel)}" data-affiliate-location="${escape(location)}">Claim with ${escape(bookie.brand)}</a></li>`;
}

// HTML string, so it can go into WordPress page content as well as Astro templates.
export function renderOfferLadder({ heading = "Today's Top 3 Betting Offers", location, count = 3, rel = DEFAULT_REL, id }: LadderOptions) {
  const all = ladderOffers();
  const shown = Math.min(count, all.length);
  const rowId = (key: string) => (id ? offerAnchor(key) : "");
  const top = all.slice(0, shown).map((offer, i) => ladderRow(offer, i + 1, `${location}_top`, undefined, rel, rowId(offer.key))).join("");
  const more = all.slice(shown).map((offer, i) => ladderRow(offer, shown + i + 1, `${location}_more`, undefined, rel, rowId(offer.key))).join("");
  return `<section class="ot-ladder"${id ? ` id="${escape(id)}"` : ""} aria-label="${escape(heading)}">`
    + `<div class="ot-ladder__head"><h2>${escape(heading)}</h2><p>New customers only · 18+ · T&amp;Cs apply</p></div>`
    + `<ol class="ot-ladder__list">${top}</ol>`
    + (more ? `<details class="ot-ladder__more"><summary><span class="ot-ladder__show">View all ${all.length} offers</span><span class="ot-ladder__hide">Show top ${shown} only</span></summary><ol class="ot-ladder__list" start="${shown + 1}">${more}</ol></details>` : "")
    + `<p class="ot-ladder__foot">18+ · BeGambleAware.org · GamCare.org.uk · Please gamble responsibly</p></section>`;
}

// Brand-only placements (match page sidebar rows 4 to 8, mobile partner grid).
//
// Compliance: naming a bookmaker and linking to it needs no terms; stating an offer needs its
// full terms visible next to it. So these placements carry a logo, the brand name, a neutral
// reason and a "See offer" link down to that partner's row in the full ladder, and nothing
// else. No amounts, no free bets, no boosts, no "up to". The reasons are checked against
// OFFER_WORDING at build time, so offer wording here fails the build instead of going live.
// Each reason must agree with that bookmaker's review in bookmakers.ts.
export const BRAND_REASONS: Record<string, string> = {
  betfred: "Heritage UK bookmaker with strong racing and Bet Builder",
  betway: "Strong football and in-play reputation",
  quinnbet: "Racing-focused UK and Irish bookmaker",
  pricedup: "Racing-led UK bookmaker with apps for iOS and Android",
  spreadex: "Spread betting alongside a standard sportsbook",
  betwright: "Newer UK sportsbook, strongest on football and racing",
  netbet: "Broad sports coverage and plenty of ways to pay",
  "10bet": "Long-running sportsbook with broad mainstream coverage",
};

const OFFER_WORDING = /[£€$%\d]|free|bonus|boost|up to|offer|bet and get|get \w+ in|deposit|stake|reward|cash ?back|money back|refund|odds|promo|code|enhanced|price|wager|token|claim|welcome|guarantee/i;

for (const [key, reason] of Object.entries(BRAND_REASONS)) {
  if (OFFER_WORDING.test(reason)) {
    throw new Error(`offerLadder: brand reason for ${key} contains offer wording ("${reason}"). Brand-only placements must state no offer.`);
  }
}

export const offerAnchor = (key: string) => `offer-${key}`;

function brandOnly({ key, bookie }: LadderOffer) {
  const reason = BRAND_REASONS[key] ?? "";
  if (OFFER_WORDING.test(reason)) throw new Error(`offerLadder: offer wording in brand reason for ${key}`);
  const style = `--ladder-brand:${escape(bookie.color)}${bookie.ink ? `;--ladder-ink:${escape(bookie.ink)}` : ""}${logoStyle(key)}`;
  const mark = logoImg(key, escape(bookie.brand));
  return { reason, style, mark };
}

type BrandPlacementOptions = {
  location: string;
  rel?: string;
};

// Desktop sidebar on match pages: every partner, in ladder order. The top `count` show the full
// offer with full terms (the same rows as the ladder). The rest are brand-only, see above.
export function renderOfferSidebar({ location, rel = DEFAULT_REL, count = 3 }: BrandPlacementOptions & { count?: number }) {
  const all = ladderOffers();
  const shown = Math.min(count, all.length);
  const top = all.slice(0, shown).map((offer, i) => ladderRow(offer, i + 1, `${location}_top`, undefined, rel)).join("");
  const rest = all.slice(shown).map((offer, i) => {
    const { reason, style, mark } = brandOnly(offer);
    return `<li class="ot-side-brand" style="${style}">`
      + `<span class="ot-ladder__rank">${shown + i + 1}</span>`
      + `<a class="ot-side-brand__logo" href="${escape(offer.bookie.offerHref)}" rel="${escape(rel)}" data-affiliate-location="${escape(`${location}_brand`)}">${mark}</a>`
      + `<div class="ot-side-brand__copy"><strong>${escape(offer.bookie.brand)}</strong>`
      + (reason ? `<p>${escape(reason)}</p>` : "")
      + `<a class="ot-side-brand__see" href="#${offerAnchor(offer.key)}">See offer</a></div></li>`;
  }).join("");
  return `<section class="ot-ladder ot-ladder--side" aria-label="Top betting offers">`
    + `<div class="ot-ladder__head"><h2>Top betting offers</h2><p>New customers only · 18+ · T&amp;Cs apply</p></div>`
    + `<ol class="ot-ladder__list">${top}</ol></section>`
    + (rest ? `<section class="ot-side-more" aria-label="More of our partners"><h2>More of our partners</h2>`
      + `<ol class="ot-side-more__list" start="${shown + 1}">${rest}</ol>`
      + `<p class="ot-ladder__foot">18+ · BeGambleAware.org · GamCare.org.uk</p></section>` : "");
}

// Mobile partner grid on match pages: brand names only, no offer claim, so no terms needed.
// "See offer" jumps to that partner's row in the full ladder lower on the page.
export function renderPartnerGrid({ location, rel = DEFAULT_REL }: BrandPlacementOptions) {
  const tiles = ladderOffers().map((offer) => {
    const { style, mark } = brandOnly(offer);
    return `<li style="${style}">`
      + `<a class="ot-partners__logo" href="${escape(offer.bookie.offerHref)}" rel="${escape(rel)}" data-affiliate-location="${escape(location)}">${mark}</a>`
      + `<a class="ot-partners__see" href="#${offerAnchor(offer.key)}">See offer</a></li>`;
  }).join("");
  return `<section class="ot-partners" aria-label="Our betting partners">`
    + `<div class="ot-partners__head"><h2>Our betting partners</h2><p>#Ad · 18+</p></div>`
    + `<ul class="ot-partners__grid">${tiles}</ul></section>`;
}

// One partner's offer in the ladder card style, for pages about a single partner (news posts),
// where the Top 3 block would be off-topic. Works for any key in bookmakers.ts with an offer.
export function renderSingleOffer({ key, heading, location, headline }: { key: string; heading: string; location: string; headline?: string }) {
  const offer = ladderOffers().find((o) => o.key === key)
    ?? (bookmakers[key]?.bonus?.terms && bookmakers[key].offerHref ? { key, bookie: bookmakers[key] } : undefined);
  if (!offer) return "";
  return `<section class="ot-ladder ot-ladder--single" aria-label="${escape(heading)}">`
    + `<div class="ot-ladder__head"><h2>${escape(heading)}</h2><p>Welcome offer for new customers · 18+ · T&amp;Cs apply</p></div>`
    + `<ul class="ot-ladder__list">${ladderRow(offer, "★", location, headline)}</ul>`
    + `<p class="ot-ladder__foot">18+ · BeGambleAware.org · GamCare.org.uk · Please gamble responsibly</p></section>`;
}

// Football tips pages: the ladder goes just above the plugin's "Previous tips" heading.
const PREVIOUS_TIPS = /<h2 class="ot-strong__history-title">/;
export function insertLadderBeforePreviousTips(html: string, location: string) {
  return PREVIOUS_TIPS.test(html) ? html.replace(PREVIOUS_TIPS, (match) => renderOfferLadder({ location }) + match) : html;
}
