// Which SendFox list a signup joins, by country.
//
// UK and Ireland share the main list (welcome sequence, UK offers). Everyone
// else joins the international list. Every contact also gets their two-letter
// country code in the SendFox field `country`, so a single market can be picked
// out later (for example African countries for a Betway Africa offer).

export const HOME_COUNTRIES = ["GB", "IE"];

const NAMES = {
  "UK": "GB", "UNITED KINGDOM": "GB", "GREAT BRITAIN": "GB", "ENGLAND": "GB",
  "SCOTLAND": "GB", "WALES": "GB", "NORTHERN IRELAND": "GB",
  "IRELAND": "IE", "REPUBLIC OF IRELAND": "IE",
};

/** A two-letter country code, or "" when unknown. */
export function countryCode(value) {
  const v = String(value || "").trim().toUpperCase();
  if (NAMES[v]) return NAMES[v];
  if (/^[A-Z]{2}$/.test(v) && v !== "XX" && v !== "T1") return v; // XX/T1: Cloudflare's unknown / Tor
  return "";
}

export const isHome = (code) => HOME_COUNTRIES.includes(code);
