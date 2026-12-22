// Email click tracker: /e/<door>/?r=<ref>[&p=/a-page-on-this-site/]
//
// p (optional) sends the reader to a page on this site other than the door's
// own, e.g. the match page of a pick in the daily email. Only same-site paths
// made of lowercase letters, digits, hyphens and slashes are accepted, so the
// tracker can never send anyone off the site.
//
// Adds the door's tag to the subscriber in SendFox, then sends them on to the
// door's page. The reader always reaches the page, even if tagging fails.
// See newsletter/doors.js for the doors and newsletter/ref.js for refs.
//
// Env: SENDFOX_API_TOKEN (secret), NEWSLETTER_LINK_SECRET (secret).
import { DOORS, UK_ONLY_TAGS } from "../../newsletter/doors.js";
import { readRef } from "../../newsletter/ref.js";
import TAG_IDS from "../../newsletter/sendfox-tags.js";

async function tag(contactId, tagId, token) {
  const res = await fetch(`https://api.sendfox.com/contacts/${contactId}/tags/${tagId}`, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) console.error(`[e] tagging ${contactId} with ${tagId} failed: ${res.status}`);
}

export async function onRequestGet({ request, params, env, waitUntil }) {
  const door = DOORS[String(params.door || "").toLowerCase()];
  const origin = new URL(request.url).origin;
  if (!door) return Response.redirect(origin + "/", 302);

  const ref = new URL(request.url).searchParams.get("r");
  const ukOnly = UK_ONLY_TAGS.has(door.tag) && request.cf?.country !== "GB";
  const tagId = door.tag && !ukOnly ? TAG_IDS[door.tag] : null;
  if (ref && tagId && env.SENDFOX_API_TOKEN) {
    const contactId = await readRef(ref, env.NEWSLETTER_LINK_SECRET);
    if (contactId) waitUntil(tag(contactId, tagId, env.SENDFOX_API_TOKEN).catch((err) => console.error("[e]", err)));
  }

  // Pages that act on the click (bridge page, preferences) keep the ref so
  // their own buttons stay tracked. It is a signed id, never an address.
  const page = new URL(request.url).searchParams.get("p");
  const sameSite = page && /^\/[a-z0-9-]+(\/[a-z0-9-]+)*\/$/.test(page);
  const to = new URL(sameSite ? page : door.to, origin);
  if (ref && (door.to === "/betfred-offer/")) to.searchParams.set("r", ref);
  return new Response(null, {
    status: 302,
    headers: { Location: to.toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}
