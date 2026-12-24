// Fills in a subscriber's `country` in SendFox from an email link click.
//
// Signups on the site get their country at signup. People moved over from
// AWeber have none, so their first click tells us. Only an empty field is ever
// filled: a country we already hold is never changed, and nobody is moved to
// another list or tagged here.
import { countryCode } from "./region.js";

// Email security scanners open links from data centres, usually in the US, so
// a click from one says nothing about where the reader is.
const DATA_CENTRE = /amazon|aws|microsoft|google|digitalocean|ovh|hetzner|linode|proofpoint|mimecast|barracuda/i;

/** The reader's two-letter country from Cloudflare's request.cf, or "". */
export function clickCountry(cf) {
  if (DATA_CENTRE.test(cf?.asOrganization || "")) return "";
  return countryCode(cf?.country);
}

/** Saves the country if the contact has none. Returns true when it was saved. */
export async function saveCountry(contactId, country, token, fetcher = fetch) {
  const url = `https://api.sendfox.com/contacts/${contactId}`;
  const headers = { Authorization: "Bearer " + token, Accept: "application/json" };
  const res = await fetcher(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    console.error(`[e] reading ${contactId} failed: ${res.status}`);
    return false;
  }
  const contact = await res.json();
  if (!Array.isArray(contact.contact_fields)) return false; // can't tell: leave it alone
  if (contact.contact_fields.some((f) => f.name === "country" && f.value)) return false;

  const saved = await fetcher(url, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ contact_fields: [{ name: "country", value: country }] }),
    signal: AbortSignal.timeout(8000),
  });
  if (!saved.ok) console.error(`[e] saving country for ${contactId} failed: ${saved.status}`);
  return saved.ok;
}
