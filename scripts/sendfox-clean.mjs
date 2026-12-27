// Daily list cleaning for the OddsTips newsletter (SendFox). Keeps the open
// rate high, so the account stays in good standing with SendFox and the mail
// providers behind it. Rules (Paul, 23 Dec 2026):
//
//   New subscribers   never opened, and we've been emailing them for NEW_DAYS:   deleted.
//   Gone quiet        opened before, but nothing for IDLE_DAYS: tagged `reengage`,
//                     which sends the one "Still want your daily tips?" email
//                     (the Re-engagement automation) and starts a GRACE_DAYS clock.
//   No reply          still no open or click GRACE_DAYS after that email:        deleted.
//   Came back         opened or clicked after the email: the tag comes off.
//   Bounced, invalid  deleted after one bounce of any kind (Paul, 27 Dec 2026: "I want
//                     no bounces"). SendFox only marks a contact as bounced when the
//                     address doesn't exist; a full inbox or a delivery loop is logged
//                     on the email alone and it keeps sending, so we read those too.
//                     Opens don't save them: mail scanners "open" emails that bounce.
//   Unsubscribed      kept as they are, so SendFox never emails them again.
//
// One warning per subscriber, ever: SendFox enrols a contact in an automation
// only once, so someone who goes quiet a second time is removed after the
// grace period without a second email. `reengage_at` (a contact field) keeps
// the date of their warning.
//
// If the open rate over the last 30 days is under 30%, the windows tighten
// (NEW_DAYS 14 -> 10, IDLE_DAYS 30 -> 21).
//
// Guards: nothing is deleted or tagged unless a Daily Shortlist broadcast went
// out in the last 3 days (otherwise people are "not opening" emails we never
// sent), and a run that would delete more than a quarter of the list stops
// before deleting anything.
//
//   node --env-file=../.sendfox.env scripts/sendfox-clean.mjs           dry run: counts only
//   node --env-file=../.sendfox.env scripts/sendfox-clean.mjs --apply   make the changes
//
// Output is counts only: never email addresses.

const TOKEN = process.env.SENDFOX_API_TOKEN;
if (!TOKEN) { console.error("SENDFOX_API_TOKEN is not set."); process.exit(1); }
const APPLY = process.argv.includes("--apply");

const TARGET_OPEN_RATE = 0.30;
const RULES = { normal: { NEW_DAYS: 14, IDLE_DAYS: 30 }, tight: { NEW_DAYS: 10, IDLE_DAYS: 21 } };
const GRACE_DAYS = 7;
const SENDING_WITHIN_DAYS = 3;
const MAX_DELETE_SHARE = 0.25;

const DAY = 86400000;
const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();
const ago = (days) => now - days * DAY;
const t = (s) => (s ? Date.parse(s) : 0);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, url, body) {
  await sleep(1100); // SendFox allows 60 requests a minute
  const res = await fetch("https://api.sendfox.com" + url, {
    method,
    headers: { Authorization: "Bearer " + TOKEN, Accept: "application/json", "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${url.split("?")[0]}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.status === 204 ? {} : res.json().catch(() => ({}));
}
async function all(url) {
  const out = [];
  for (let page = 1; page < 200; page++) {
    const j = await api("GET", url + (url.includes("?") ? "&" : "?") + `page=${page}&per_page=1000`);
    const rows = Array.isArray(j) ? j : j.data ?? [];
    out.push(...rows);
    if (Array.isArray(j) || !j.next_page_url || !rows.length) break;
  }
  return out;
}
const qs = (filter) => Object.entries(filter).map(([k, v]) =>
  Array.isArray(v) ? v.map((x) => `filter[${k}][]=${encodeURIComponent(x)}`).join("&") : `filter[${k}]=${encodeURIComponent(v)}`).join("&");

// ---- setup: the reengage tag and the reengage_at field ----
const tags = await all("/contact-tags");
const reengageTag = tags.find((x) => x.name === "reengage");
if (!reengageTag) { console.error('No "reengage" tag. Run scripts/sendfox-setup.mjs --apply first.'); process.exit(1); }
const fields = await all("/contact-fields");
if (!fields.some((f) => f.name === "reengage_at")) {
  if (APPLY) await api("POST", "/contact-fields", { label: "reengage_at", type: "text" });
  else console.log('(would create the contact field "reengage_at")');
}

// ---- are we sending? and the open rate over 30 days ----
const campaigns = (await all("/campaigns")).filter((c) => c.sent_at);
const lastSent = Math.max(0, ...campaigns.map((c) => t(c.sent_at)));
const sending = lastSent >= ago(SENDING_WITHIN_DAYS);
const recent = campaigns.filter((c) => t(c.sent_at) >= ago(30));
const sent = recent.reduce((n, c) => n + (c.sent_count || 0), 0);
const opened = recent.reduce((n, c) => n + (c.unique_open_count || 0), 0);
const openRate = sent ? opened / sent : null;
const mode = openRate != null && openRate < TARGET_OPEN_RATE ? "tight" : "normal";
const { NEW_DAYS, IDLE_DAYS } = RULES[mode];

const active = Number((await api("GET", "/contacts?count_only=true&" + qs({ status: "active" }))).count ?? 0)
  || (await all("/contacts")).filter((c) => !c.unsubscribed_at).length;

console.log(`Open rate, last 30 days: ${openRate == null ? "no broadcasts yet" : (openRate * 100).toFixed(1) + "%"} (${opened} of ${sent}). Rules: ${mode} (new ${NEW_DAYS} days, quiet ${IDLE_DAYS} days, grace ${GRACE_DAYS} days).`);
console.log(`Subscribed contacts: ${active}. Last broadcast: ${lastSent ? new Date(lastSent).toISOString().slice(0, 10) : "never"}.`);

// ---- who's who ----
const fieldOf = (c, name) => (c.contact_fields || []).find((f) => f.name === name)?.value ?? null;
async function withFields(rows) {
  const out = [];
  for (const c of rows) out.push(c.contact_fields ? c : await api("GET", `/contacts/${c.id}`));
  return out;
}

const bouncedIds = new Set();
for (const c of recent) {
  for (const row of await all(`/campaigns/${c.id}/engagement?type=bounced`)) bouncedIds.add(row.contact_id);
}
const bouncedOnSend = [];
for (const id of bouncedIds) {
  try { bouncedOnSend.push(await api("GET", `/contacts/${id}`)); }
  catch (e) { if (!/: 404 /.test(e.message)) throw e; } // already deleted
}
const bounced = [...new Map([
  ...(await all("/contacts?" + qs({ status: "bounced" }))),
  ...(await all("/contacts?" + qs({ status: "invalid" }))),
  ...bouncedOnSend.map((c) => c.data ?? c).filter((c) => c.id),
].map((c) => [c.id, c])).values()];

const neverOpened = (await all("/contacts?" + qs({ never_opened: true, never_clicked: true, created_before: iso(ago(NEW_DAYS)) })))
  .filter((c) => !c.unsubscribed_at && c.first_sent_at && t(c.first_sent_at) <= ago(NEW_DAYS));

const quiet = (await all("/contacts?" + qs({ last_opened_before: iso(ago(IDLE_DAYS)), not_tag_ids: [reengageTag.id] })))
  .filter((c) => !c.unsubscribed_at && t(c.last_clicked_at) < ago(IDLE_DAYS) && t(c.last_sent_at) >= ago(SENDING_WITHIN_DAYS));

const warned = await withFields(await all("/contacts?" + qs({ tag_ids: [reengageTag.id] })));
const noReply = [], cameBack = [];
for (const c of warned) {
  const since = t(fieldOf(c, "reengage_at"));
  if (!since) continue;
  if (t(c.last_opened_at) > since || t(c.last_clicked_at) > since) cameBack.push(c);
  else if (since <= ago(GRACE_DAYS) && !c.unsubscribed_at) noReply.push(c);
}

const toDelete = [...new Map([...bounced, ...neverOpened, ...noReply].map((c) => [c.id, c])).values()];
console.log(`Delete: ${toDelete.length} (bounced or invalid ${bounced.length}, never opened ${neverOpened.length}, no reply to the check-in ${noReply.length}).`);
console.log(`Send the "Still want your daily tips?" email: ${quiet.length}. Came back after it: ${cameBack.length}.`);

// ---- guards ----
if (!sending) {
  console.log(`Paused: no broadcast in the last ${SENDING_WITHIN_DAYS} days, so nobody is deleted or tagged. Bounced and invalid contacts are still removed.`);
}
const deletable = sending ? toDelete : bounced;
if (deletable.length > Math.max(5, active * MAX_DELETE_SHARE)) {
  console.error(`Stopped: ${deletable.length} deletions is more than a quarter of the list. Nothing changed; check the rules before running again.`);
  process.exit(2);
}
if (!APPLY) { console.log("Dry run: nothing changed. Add --apply to make these changes."); process.exit(0); }

// ---- act ----
let done = { deleted: 0, warned: 0, back: 0 };
for (const c of deletable) { await api("DELETE", `/contacts/${c.id}`); done.deleted++; }
if (sending) {
  const today = new Date(now).toISOString().slice(0, 10);
  for (const c of quiet) {
    await api("PATCH", `/contacts/${c.id}`, { contact_fields: [{ name: "reengage_at", value: today }] });
    await api("POST", `/contacts/${c.id}/tags/${reengageTag.id}`);
    done.warned++;
  }
  for (const c of cameBack) { await api("DELETE", `/contacts/${c.id}/tags/${reengageTag.id}`); done.back++; }
}
console.log(`Done: deleted ${done.deleted}, sent the check-in to ${done.warned}, ${done.back} came back.`);
