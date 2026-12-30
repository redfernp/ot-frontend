// Sets up the OddsTips newsletter in SendFox: tags, the `ref` contact field,
// the international list (non-UK signups, kept out of the Betfred welcome
// sequence) and the welcome and Betfred automations (created switched off).
//
//   node scripts/sendfox-setup.mjs --preview <dir>   write each email as HTML, no API calls
//   node --env-file=<path to .sendfox.env> scripts/sendfox-setup.mjs           dry run
//   node --env-file=<path to .sendfox.env> scripts/sendfox-setup.mjs --apply   make the changes
//
// .sendfox.env holds SENDFOX_API_TOKEN (and optionally SENDFOX_FROM_EMAIL).
// Keep it outside the repo. SENDFOX_LIST_ID defaults to 689915.
//
// Safe to run again: existing tags, the field and automations with the same
// title are left alone. Writes newsletter/sendfox-tags.js with the tag ids
// the click tracker needs and newsletter/sendfox-lists.js; commit both after
// an --apply run.
//
// Still done by hand in the SendFox app afterwards (the API cannot do these):
//   - Welcome: a condition before emails 2 to 5, "has tag betfred", Yes path ends.
//   - Betfred: a condition before emails 2 to 5, "has tag betfred-customer", Yes path ends.
//   - Check the sender, send a test of each email, then switch both on.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TAG_NAMES } from "../newsletter/doors.js";
import { SEQUENCES, emailHtml } from "../newsletter/sequences.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const previewAt = args.indexOf("--preview");

if (previewAt >= 0) {
  const dir = path.resolve(args[previewAt + 1] || "email-previews");
  fs.mkdirSync(dir, { recursive: true });
  for (const seq of SEQUENCES) {
    seq.emails.forEach((email, i) => {
      const name = `${seq.title.toLowerCase().replace(" sequence", "").replaceAll(" ", "-")}-${i + 1}.html`;
      const html = emailHtml(email, seq).replace("<body", `<body data-subject="${email.subject}"`)
        .replace('<table role="presentation" width="100%"', `<p style="font:13px Arial;color:#5a6478;margin:0 4px 10px;">Subject: <b>${email.subject}</b><br>Preview: ${email.preview}<br>Sends ${i === 0 ? `${email.delayHours}h after the trigger` : "24h after the previous email"}</p><table role="presentation" width="100%"`);
      fs.writeFileSync(path.join(dir, name), html);
    });
  }
  console.log("Previews written to", dir);
  process.exit(0);
}

const TOKEN = process.env.SENDFOX_API_TOKEN;
const LIST_ID = Number(process.env.SENDFOX_LIST_ID || 689915);
const FROM_EMAIL = process.env.SENDFOX_FROM_EMAIL || "info@oddstips.co.uk";
if (!TOKEN) {
  console.error("SENDFOX_API_TOKEN is not set. Run with node --env-file=<path to .sendfox.env>.");
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, url, body) {
  await sleep(1100); // SendFox allows 60 requests a minute
  const res = await fetch("https://api.sendfox.com" + url, {
    method,
    headers: { Authorization: "Bearer " + TOKEN, Accept: "application/json", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}: ${text.slice(0, 300)}`);
  return data;
}
async function all(url) {
  const out = [];
  for (let page = 1; page < 50; page++) {
    const d = await api("GET", `${url}${url.includes("?") ? "&" : "?"}page=${page}`);
    const rows = d.data ?? d;
    out.push(...rows);
    if (!d.last_page || page >= d.last_page || !rows.length) break;
  }
  return out;
}
const act = async (label, fn) => {
  console.log(`${APPLY ? "DO " : "WOULD "} ${label}`);
  return APPLY ? fn() : null;
};

const me = await api("GET", "/me");
console.log(`Account: ${me.name ?? me.id ?? "ok"}${APPLY ? "" : "  (dry run: nothing will change)"}`);

// 1. Tags
const tags = new Map((await all("/contact-tags")).map((t) => [t.name, t.id]));
for (const name of TAG_NAMES) {
  if (tags.has(name)) continue;
  const t = await act(`create tag "${name}"`, () => api("POST", "/contact-tags", { name }));
  if (t) tags.set(name, t.id ?? t.data?.id);
}
const tagIds = Object.fromEntries(TAG_NAMES.filter((n) => tags.get(n)).map((n) => [n, tags.get(n)]));
if (APPLY) {
  fs.writeFileSync(path.join(ROOT, "newsletter", "sendfox-tags.js"),
    "// SendFox tag ids by name. Written by scripts/sendfox-setup.mjs; do not edit by hand.\n" +
    `export default ${JSON.stringify(tagIds, null, 2)};\n`);
  console.log("Wrote newsletter/sendfox-tags.js", tagIds);
}

// 1b. International list for non-UK signups
const INTL = "OddsTips international";
const lists = await all("/lists");
let intl = lists.find((l) => l.name === INTL);
if (intl) console.log(`List "${INTL}" exists (${intl.id})`);
else intl = await act(`create list "${INTL}"`, () => api("POST", "/lists", { name: INTL }));
const intlId = intl?.id ?? intl?.data?.id;

// 1c. UK and Ireland people moved over from AWeber. They get the daily email
// (UK edition) but not the welcome sequence, which starts on the UK list.
const MOVED = "OddsTips from AWeber";
let moved = lists.find((l) => l.name === MOVED);
if (moved) console.log(`List "${MOVED}" exists (${moved.id})`);
else moved = await act(`create list "${MOVED}"`, () => api("POST", "/lists", { name: MOVED }));
const movedId = moved?.id ?? moved?.data?.id;
if (APPLY && intlId && movedId) {
  const ids = { international: intlId, aweber: movedId };
  fs.writeFileSync(path.join(ROOT, "newsletter", "sendfox-lists.js"),
    "// SendFox list ids. Written by scripts/sendfox-setup.mjs; do not edit by hand.\n" +
    "// The UK list (welcome sequence) is the SENDFOX_LIST_ID env var.\n" +
    `export default ${JSON.stringify(ids, null, 2)};\n`);
  console.log("Wrote newsletter/sendfox-lists.js", ids);
}

// 2. The `ref` field (signed subscriber id used in every email link)
const fields = await all("/contact-fields");
const ref = fields.find((f) => (f.name ?? f.label) === "ref" || f.label === "ref");
if (ref) console.log(`Field "ref" exists (name: ${ref.name ?? ref.label})`);
else {
  const f = await act('create contact field "ref"', () => api("POST", "/contact-fields", { label: "ref", type: "text" }));
  if (f) console.log("Created field:", JSON.stringify(f));
}

// 3. Automations, created switched off
const existing = new Set((await all("/automations")).map((a) => a.title));
for (const seq of SEQUENCES) {
  if (seq.paused) { console.log(`Automation "${seq.title}" is paused, skipped`); continue; }
  if (existing.has(seq.title)) { console.log(`Automation "${seq.title}" exists, skipped`); continue; }
  const trigger = seq.trigger.startsWith("list")
    ? { trigger_type: "apply_list", trigger_list_id: seq.trigger === "list:international" ? intlId : LIST_ID }
    : { trigger_type: "apply_tag", trigger_contact_tag_id: tags.get(seq.trigger.slice(4)) };
  if (seq.trigger.startsWith("tag:") && !trigger.trigger_contact_tag_id && APPLY) throw new Error(`No tag for ${seq.trigger}`);
  const auto = await act(`create automation "${seq.title}" (${seq.trigger}, off) with ${seq.emails.length} emails`,
    () => api("POST", "/automations", { title: seq.title, ...trigger, active: false }));
  if (!auto) continue;
  const autoId = auto.id ?? auto.data?.id;
  for (const email of seq.emails) {
    await api("POST", `/automations/${autoId}/emails`, {
      subject: email.subject,
      preview_text: email.preview,
      html: emailHtml(email, seq),
      from_name: "OddsTips",
      ...(FROM_EMAIL ? { from_email: FROM_EMAIL } : {}),
      delay_hours: email.delayHours,
    });
    console.log(`   added "${email.subject}"`);
  }
}
console.log(APPLY ? "Done. Finish the conditions in the SendFox app (see the top of this file)." : "Dry run finished. Add --apply to make these changes.");
