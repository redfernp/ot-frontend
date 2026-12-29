// Newsletter signup: adds the address to the OddsTips SendFox list.
//
// Env (Cloudflare Pages project settings, production and preview):
//   SENDFOX_API_TOKEN  secret, personal access token from sendfox.com/account/oauth
//   SENDFOX_LIST_ID    the list UK subscribers join (starts the welcome sequence)
//   NEWSLETTER_LINK_SECRET  secret, signs the subscriber ref used in email links
//
// Works with and without JavaScript. The homepage script posts with
// Accept: application/json and gets JSON back; a plain form post is sent
// on to the thank-you page (or back to the homepage with an error flag).
// Both routes end on the thank-you page, which carries the subscriber's ref
// so its Betfred button is tracked (see newsletter/ref.js).
//
// UK check: signups from outside the UK and Ireland (newsletter/region.js) join the international list from
// newsletter/sendfox-lists.js instead, get the `non-uk` tag, and see the
// thank-you page without the Betfred box.
import { makeRef } from "../../newsletter/ref.js";
import LISTS from "../../newsletter/sendfox-lists.js";
import TAG_IDS from "../../newsletter/sendfox-tags.js";
import { countryCode, isHome } from "../../newsletter/region.js";
import { keepOneList } from "../../newsletter/one-list.js";

const THANKS = "/thanks-signing-football-tips-newsletter/";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function backTo(request) {
  // No-JS error redirect: back to the page the form was on (same site only).
  const origin = new URL(request.url).origin;
  try {
    const ref = new URL(request.headers.get("Referer") || "");
    if (ref.origin === origin) return ref.pathname;
  } catch {}
  return "/";
}

function reply(request, status, body) {
  const wantsJson = (request.headers.get("Accept") || "").includes("application/json");
  if (wantsJson) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  const origin = new URL(request.url).origin;
  const target = body.ok
    ? body.next || THANKS
    : backTo(request) + "?signup=" + encodeURIComponent(body.error || "failed") + "#newsletter";
  return Response.redirect(origin + target, 303);
}

async function readFields(request) {
  const type = request.headers.get("Content-Type") || "";
  if (type.includes("application/json")) return request.json();
  const form = await request.formData();
  return Object.fromEntries(form);
}

export async function onRequestPost({ request, env, waitUntil }) {
  let fields;
  try {
    fields = await readFields(request);
  } catch {
    return reply(request, 400, { ok: false, error: "invalid" });
  }

  // Honeypot: real people never see or fill this field.
  if (fields.website) return reply(request, 200, { ok: true, status: "subscribed" });

  // Consent tick is required by law; the forms won't submit without it, and a
  // post that skips the form is refused here too.
  if (!fields.consent) return reply(request, 422, { ok: false, error: "consent" });

  const email = String(fields.email || "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) {
    return reply(request, 422, { ok: false, error: "email" });
  }

  const listId = Number(env.SENDFOX_LIST_ID);
  if (!env.SENDFOX_API_TOKEN || !Number.isInteger(listId) || listId <= 0) {
    console.error("[subscribe] SENDFOX_API_TOKEN or SENDFOX_LIST_ID is not set");
    return reply(request, 503, { ok: false, error: "unavailable" });
  }

  // UK and Ireland join the main list; see newsletter/region.js.
  const country = countryCode(request.cf?.country);
  const uk = isHome(country);
  const intlList = Number(LISTS.international);
  if (!uk && !intlList) console.error("[subscribe] no international list; non-UK signup joins the UK list");
  const ip = request.headers.get("CF-Connecting-IP") || undefined;
  const payload = { email, lists: [uk || !intlList ? listId : intlList] };
  if (!uk && TAG_IDS["non-uk"]) payload.contact_tags = [TAG_IDS["non-uk"]];
  if (country) payload.contact_fields = [{ name: "country", value: country }];
  if (ip) {
    payload.ip_address = ip;
    // This is the person's own signup, so a previously unsubscribed address
    // gets SendFox's consent email instead of being silently ignored.
    payload.resubscribe = true;
  }

  let response;
  try {
    response = await fetch("https://api.sendfox.com/contacts", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.SENDFOX_API_TOKEN,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    console.error("[subscribe] SendFox request failed:", err);
    return reply(request, 502, { ok: false, error: "failed" });
  }

  if (response.status === 429) return reply(request, 429, { ok: false, error: "busy" });
  if (response.status === 400 || response.status === 422) {
    return reply(request, 422, { ok: false, error: "email" });
  }
  if (!response.ok) {
    console.error("[subscribe] SendFox returned", response.status, await response.text());
    return reply(request, 502, { ok: false, error: "failed" });
  }

  const contact = await response.json().catch(() => ({}));
  waitUntil(keepOneList(contact.id, uk || !intlList, env));
  const ref = await saveRef(contact.id, env);
  const query = new URLSearchParams();
  if (ref) query.set("r", ref);
  if (!uk) query.set("intl", "1");
  return reply(request, 200, {
    ok: true,
    status: contact.subscription_status || "subscribed",
    confirm: Boolean(contact.resubscribe_confirmation_sent),
    next: THANKS + (query.size ? "?" + query : ""),
  });
}

// Stores the subscriber's signed ref in the SendFox field `ref`, which email
// links read as {{contact.fields.ref}}. A failure here never blocks a signup.
export async function saveRef(id, env) {
  if (!Number.isInteger(id) || !env.NEWSLETTER_LINK_SECRET) return null;
  try {
    const ref = await makeRef(id, env.NEWSLETTER_LINK_SECRET);
    const res = await fetch(`https://api.sendfox.com/contacts/${id}`, {
      method: "PATCH",
      headers: {
        Authorization: "Bearer " + env.SENDFOX_API_TOKEN,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ contact_fields: [{ name: "ref", value: ref }] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[subscribe] saving ref failed:", res.status, await res.text());
    return ref;
  } catch (err) {
    console.error("[subscribe] saving ref failed:", err);
    return null;
  }
}

export function onRequest({ request }) {
  return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
}
