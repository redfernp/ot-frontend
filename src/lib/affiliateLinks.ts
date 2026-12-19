// Affiliate link registry. Every outbound affiliate URL on the site goes through
// a self-hosted /go/{slug}/ redirector so we can fire a GA4 affiliate_click event
// before the browser leaves Oddstips.
//
// Destinations point at the partner network directly (Betfred, Betway, Tipstrr
// etc), bypassing the EveryTip /go/ middleman. Affiliate IDs baked into the URLs
// route commission to the correct (EveryTip) account; the redirects.txt source
// of truth lives on the EveryTip server and we mirror the relevant slugs here.
//
// When adding a new affiliate destination:
//   1. Pick a stable, lowercase, hyphenated slug
//   2. Add the direct URL (with affiliate ID) and a brand label
//   3. Use /go/{slug}/ in any template/data file that links to it
//   4. The static path is generated automatically by src/pages/go/[slug].astro
//
// One slug differs from the bookmaker key in bookmakers.ts:
//   - netbet (bookmaker key) -> /go/netbet-50/

export type AffiliateLink = {
  destination: string;
  brand: string;
};

export const affiliateLinks: Record<string, AffiliateLink> = {
  "betfred": {
    destination: "https://bfpartners.click/o/t9b-WJ?lpage=dRMZ-2&site_id=54649&r_id=332",
    brand: "Betfred",
  },
  // Clicks from our emails (via the /betfred-offer/ bridge and the thank-you
  // page). Same destination as "betfred" until Betfred issues a separate
  // tracking link for email, so email sign-ups can be counted on their own.
  "betfred-email": {
    destination: "https://bfpartners.click/o/t9b-WJ?lpage=dRMZ-2&site_id=54649&r_id=332",
    brand: "Betfred",
  },
  "betway": {
    destination: "https://betway.com/bwp/bet10get40/en-gb/?s=bw41213&a=spadid223931",
    brand: "Betway",
  },
  "quinnbet": {
    destination: "https://quinnbet.click/o/p8sdpa?lpage=YuZWlV",
    brand: "QuinnBet",
  },
  "spreadex": {
    destination: "https://spreadex.com/?tid=786574",
    brand: "Spreadex",
  },
  "betwright": {
    destination: "https://refer.onyxaffiliates.com/redirect?cid=67ff798c7766cd997e38e84f&oid=644901df3d562de33590ec88&bid=67410b9e621f8bfcbc8e2170&pid=&customParameter=",
    brand: "BetWright",
  },
  "netbet-50": {
    destination: "https://banners.livepartners.com/view.php?z=72193",
    brand: "NetBet",
  },
  "pricedup": {
    destination: "https://priceduplinks.com/wugfmauyk",
    brand: "Pricedup",
  },
  "priceduptandcs": {
    destination: "https://priceduplinks.com/wjdbwhe64",
    brand: "Pricedup",
  },
  "10bet": {
    destination: "https://track.10bet.com/C.ashx?btag=a_52705b_6192c_&affid=1680674&siteid=52705&adid=6192&c=",
    brand: "10Bet",
  },
  "footballer-tips-tipstrr": {
    destination: "https://tipstrr.com/football?via=everytip",
    brand: "Pro Football Tips",
  },
};

// Helper for building cloaked URLs from a slug. Always returns the trailing
// slash form to match Astro's default static output.
export function affiliateLink(slug: string): string {
  return `/go/${slug}/`;
}
