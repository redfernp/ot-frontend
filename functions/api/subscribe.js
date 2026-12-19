// Newsletter signup: adds the address to the OddsTips SendFox list.
//
// Env (Cloudflare Pages project settings, production and preview):
//   SENDFOX_API_TOKEN  secret, personal access token from sendfox.com/account/oauth
//   SENDFOX_LIST_ID    the list new subscribers join
//   NEWSLETTER_LINK_SECRET  secret, signs the subscriber ref used in email links
//
// Works with and without JavaScript. The homepage script posts with
// Accept: application/json and gets JSON back; a plain form post is sent
// on to the thank-you page (or back to the homepage with an error flag).
// Both routes end on the thank-you page, which carries the subscriber's ref
// so its Betfred button is tracked (see newsletter/ref.js).
import { makeRef } from "../../newsletter/ref.js";

const THANKS = "/thanks-signing-football-tips-newsletter/";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function reply(request, status, body) {
  const wantsJson = (request.headers.get("Accept") || "").includes("application/json");
  if (wantsJson) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  const origin = new URL(request.url).origin;
  const thanks = THANKS + (body.ref ? "?r=" + encodeURIComponent(body.ref) : "");
  const target = body.ok ? thanks : "/?signup=" + encodeURIComponent(body.error || "failed") + "#newsletter";
  return Response.redirect(origin + target, 303);
}

async function readFields(request) {
  const type = request.headers.get("Content-Type") || "";
  if (type.includes("application/json")) return request.json();
  const form = await request.formData();
  return Object.fromEntries(form);
}

export async function onRequestPost({ request, env }) {
  let fields;
  try {
    fields = await readFields(request);
  } catch {
    return reply(request, 400, { ok: false, error: "invalid" });
  }

  // Honeypot: real people never see or fill this field.
  if (fields.website) return reply(request, 200, { ok: true, status: "subscribed" });

  const email = String(fields.email || "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 254) {
    return reply(request, 422, { ok: false, error: "email" });
  }

  const listId = Number(env.SENDFOX_LIST_ID);
  if (!env.SENDFOX_API_TOKEN || !Number.isInteger(listId) || listId <= 0) {
    console.error("[subscribe] SENDFOX_API_TOKEN or SENDFOX_LIST_ID is not set");
    return reply(request, 503, { ok: false, error: "unavailable" });
  }

  const ip = request.headers.get("CF-Connecting-IP") || undefined;
  const payload = { email, lists: [listId] };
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
  const ref = await saveRef(contact.id, env);
  return reply(request, 200, {
    ok: true,
    status: contact.subscription_status || "subscribed",
    confirm: Boolean(contact.resubscribe_confirmation_sent),
    ref,
  });
}

// Stores the subscriber's signed ref in the SendFox field `ref`, which email
// links read as {{contact.fields.ref}}. A failure here never blocks a signup.
async function saveRef(id, env) {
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
