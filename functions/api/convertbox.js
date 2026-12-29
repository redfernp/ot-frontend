// ConvertBox popup signups: ConvertBox's "Webhooks" integration posts here
// (server to server) when someone fills in an OddsTips popup, and we add them
// to SendFox the same way functions/api/subscribe.js does.
//
// ConvertBox has no SendFox integration and its webhook only takes a URL, so
// everything is decided here. The request comes from ConvertBox's servers, not
// the visitor, so Cloudflare's country is ConvertBox's, not theirs:
//   - the popup's hidden `country` field (the ot_cc cookie) wins: UK and
//     Ireland join the main list, everyone else the international list;
//   - no country (VPN, blocked cookie): the international list, the same as
//     the site forms, so two signups never put one person on both lists.
// Field NAMES (never values) are logged so the payload shape can be checked
// with ConvertBox's "Send test" button.
import LISTS from "../../newsletter/sendfox-lists.js";
import TAG_IDS from "../../newsletter/sendfox-tags.js";
import { saveRef } from "./subscribe.js";
import { countryCode, isHome } from "../../newsletter/region.js";
import { keepOneList } from "../../newsletter/one-list.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

// Flattens nested objects to "a.b.c" keys so the email and country can be
// found wherever ConvertBox puts them.
function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    else if (Array.isArray(v)) v.forEach((item, i) => (item && typeof item === "object" ? flatten(item, `${key}.${i}`, out) : (out[`${key}.${i}`] = item)));
    else out[key] = v;
  }
  return out;
}

async function readBody(request) {
  const type = request.headers.get("Content-Type") || "";
  if (type.includes("application/json")) return request.json();
  if (type.includes("form")) return Object.fromEntries(await request.formData());
  const text = await request.text();
  try { return JSON.parse(text); } catch { return Object.fromEntries(new URLSearchParams(text)); }
}

function findEmail(flat) {
  const byName = Object.entries(flat).find(([k, v]) => /(^|\.)e-?mail(_address)?$/i.test(k) && EMAIL.test(String(v || "").trim()));
  if (byName) return String(byName[1]).trim().toLowerCase();
  const any = Object.values(flat).find((v) => typeof v === "string" && EMAIL.test(v.trim()));
  return any ? any.trim().toLowerCase() : "";
}

function findCountry(flat) {
  for (const [k, v] of Object.entries(flat)) {
    if (/(^|\.)(country(_?code)?|geo\.country)$/i.test(k) && typeof v === "string" && v.trim()) return v.trim();
  }
  return "";
}


export async function onRequestPost({ request, env, waitUntil }) {
  let body;
  try {
    body = await readBody(request);
  } catch {
    return json(400, { ok: false, error: "invalid" });
  }
  const flat = flatten(body);
  console.log("[convertbox] fields:", Object.keys(flat).join(", "));

  const email = findEmail(flat);
  if (!email || email.length > 254) return json(422, { ok: false, error: "email" });
  // ConvertBox's "Send test" button uses a dummy convertbox.com address. Adding it
  // would start the welcome emails to an address that bounces, so stop here.
  if (email.endsWith("@convertbox.com")) return json(200, { ok: true, test: true });

  const listId = Number(env.SENDFOX_LIST_ID);
  if (!env.SENDFOX_API_TOKEN || !Number.isInteger(listId) || listId <= 0) {
    console.error("[convertbox] SENDFOX_API_TOKEN or SENDFOX_LIST_ID is not set");
    return json(503, { ok: false, error: "unavailable" });
  }

  // The popups' hidden `country` field holds the ot_cc cookie (functions/api/cc.js).
  const country = countryCode(findCountry(flat));
  const uk = isHome(country);
  const intlList = Number(LISTS.international);
  const payload = { email, lists: [uk || !intlList ? listId : intlList] };
  if (!uk && TAG_IDS["non-uk"]) payload.contact_tags = [TAG_IDS["non-uk"]];
  if (country) payload.contact_fields = [{ name: "country", value: country }];
  console.log("[convertbox] country:", country || "(none)", "->", uk ? "uk" : "intl");

  let res;
  try {
    res = await fetch("https://api.sendfox.com/contacts", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.SENDFOX_API_TOKEN, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    console.error("[convertbox] SendFox request failed:", err);
    return json(502, { ok: false, error: "failed" });
  }
  if (!res.ok) {
    console.error("[convertbox] SendFox returned", res.status, (await res.text()).slice(0, 300));
    return json(res.status === 429 ? 429 : 502, { ok: false, error: "failed" });
  }
  const contact = await res.json().catch(() => ({}));
  waitUntil(keepOneList(contact.id, uk || !intlList, env));
  await saveRef(contact.id, env);
  return json(200, { ok: true, list: uk ? "uk" : "intl" });
}

export function onRequest() {
  return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
}
