// Remembers the visitor's country in the `ot_cc` cookie. The page script in
// BaseLayout calls this once per visitor; the ConvertBox popups read the
// cookie into a hidden `country` field so their webhook (which comes from
// ConvertBox's servers, not the visitor) knows where the signup is from.
// Holds only a country code: no identifier, nothing about the person.
import { countryCode } from "../../newsletter/region.js";

export function onRequestGet({ request }) {
  const cc = countryCode(request.cf?.country) || "unknown";
  return new Response(null, {
    status: 204,
    headers: {
      "Set-Cookie": `ot_cc=${cc}; Path=/; Max-Age=2592000; SameSite=Lax; Secure`,
      "Cache-Control": "no-store",
    },
  });
}
