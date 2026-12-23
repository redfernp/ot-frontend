// Create the day's email in SendFox from the built page
// /email/daily/<day>-uk.html (and -intl.html), see src/lib/dailyEmail.ts.
//
//   node --env-file=../.sendfox.env scripts/sendfox-daily.mjs                 drafts for today (UK date)
//   node --env-file=../.sendfox.env scripts/sendfox-daily.mjs --day 2026-12-23
//   node --env-file=../.sendfox.env scripts/sendfox-daily.mjs --edition intl      one edition only
//   node --env-file=../.sendfox.env scripts/sendfox-daily.mjs --schedule 08:00 schedule instead of draft
//
// Drafts are safe: nothing goes out until someone sends or schedules them.
// --schedule sends to real subscribers at that UK time, so only use it once
// the day's draft has been checked.
//
// Env: SENDFOX_API_TOKEN, SENDFOX_LIST_ID (the UK list). Optional SITE (default the live site) to read a
// preview deploy instead.
import LISTS from "../newsletter/sendfox-lists.js";

const SITE = (process.env.SITE || "https://www.oddstips.co.uk").replace(/\/+$/, "");
const TOKEN = process.env.SENDFOX_API_TOKEN;
if (!TOKEN) throw new Error("SENDFOX_API_TOKEN is not set (use --env-file=../.sendfox.env)");

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const day = arg("day") || new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const at = arg("schedule");

/** "2026-12-23" + "08:00" UK time -> ISO in UTC, allowing for BST. */
function ukToIso(date, time) {
  const guess = new Date(`${date}T${time}:00Z`);
  const ukHour = Number(guess.toLocaleTimeString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/London" }));
  const offset = (ukHour - guess.getUTCHours() + 24) % 24; // 0 in winter, 1 in summer
  return new Date(guess.getTime() - offset * 3600000).toISOString();
}

const pick = (html, re) => html.match(re)?.[1]?.replace(/&quot;/g, '"').replace(/&amp;/g, "&") ?? "";

const EDITIONS = [
  // the UK list, plus UK and Ireland people moved from AWeber (no welcome sequence)
  { edition: "uk", lists: [Number(process.env.SENDFOX_LIST_ID), LISTS.aweber] },
  { edition: "intl", lists: [LISTS.international] },
];

const only = arg("edition"); // "uk" or "intl" to make just one
for (const { edition, lists } of EDITIONS.filter((e) => !only || e.edition === only)) {
  if (!lists.every(Boolean)) throw new Error(`Missing SendFox list id for the ${edition} edition in newsletter/sendfox-lists.js`);
  const url = `${SITE}/email/daily/${day}-${edition}.html`;
  const res = await fetch(url, { headers: { "Cache-Control": "no-cache" } });
  if (!res.ok) throw new Error(`${url}: ${res.status}. Has the site built today's email yet?`);
  // Cloudflare can add its own <script> tags to pages; an email has no use for them.
  let html = (await res.text()).replace(/<script\b[\s\S]*?<\/script>/gi, "");
  // SendFox refuses a broadcast without an unsubscribe link. The page has one
  // (dailyEmail.ts); this covers a build from before it was added.
  if (!html.includes("{{unsubscribe_url}}")) {
    html = html.replace(/at oddstips\.co\.uk\.<\/p>/, 'at oddstips.co.uk. <a href="{{unsubscribe_url}}" style="color:#5a6478;">Unsubscribe</a>.</p>');
    if (!html.includes("{{unsubscribe_url}}")) html = html.replace("</body>", '<p style="text-align:center;font-size:12px;"><a href="{{unsubscribe_url}}">Unsubscribe</a></p></body>');
  }
  const subject = pick(html, /<title>([^<]*)<\/title>/);
  const preview = pick(html, /<meta name="ot-preview" content="([^"]*)"/);
  if (pick(html, /<meta name="ot-sendable" content="([^"]*)"/) !== "true") {
    console.log(`${edition}: nothing worth sending on ${day} (no Tier 1 football, no racing). Skipped.`);
    continue;
  }

  const body = {
    title: `Daily Shortlist ${day} (${edition.toUpperCase()})`,
    subject,
    preview_text: preview,
    html,
    from_name: "OddsTips",
    from_email: "info@oddstips.co.uk",
    lists,
    web_publish: false, // email first: never on a public SendFox page
  };
  if (at) body.scheduled_at = ukToIso(day, at);

  const r = await fetch("https://api.sendfox.com/campaigns", {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${edition}: SendFox ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
  console.log(`${edition}: ${at ? `scheduled for ${at} UK` : "draft"} campaign ${j.id}, "${subject}"`);
  console.log(`  https://sendfox.com/dashboard/emails/${j.id}/edit`);
}
