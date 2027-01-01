// The Daily Shortlist: check it, draft it in SendFox, and send it once approved.
// The email itself is the built page /email/daily/<day>-uk (and -intl), see
// src/lib/dailyEmail.ts. The ot-daily-shortlist skill runs this.
//
//   node --env-file=../.sendfox.env scripts/sendfox-daily.mjs --check           read only: today's email, list sizes, last send
//   node --env-file=../.sendfox.env scripts/sendfox-daily.mjs                   make (or refresh) today's drafts
//   node --env-file=../.sendfox.env scripts/sendfox-daily.mjs --send 123,124    send those drafts now
//   node --env-file=../.sendfox.env scripts/sendfox-daily.mjs --send 123,124 --at 08:00   or later today, UK time
//
// Options: --day 2026-12-26, --edition uk|intl (one edition only),
// --subject "..." for a subject Paul chose himself: give it when drafting and again with --send.
//
// --results-ok: only when Paul has checked "Yesterday's picks" after a RESULTS NOT CONFIRMED message.
//
// --send goes to real subscribers: only use it on drafts Paul has approved.
// It refuses drafts for another day, with the wrong lists, or already sent, and
// a day that has gone out can't be drafted or sent again.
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
const at = arg("at");
const ownSubject = arg("subject");
const CHECK = process.argv.includes("--check");
const SEND = process.argv.includes("--send");
const RESULTS_OK = process.argv.includes("--results-ok");
const UNSURE = "RESULTS NOT CONFIRMED: the site could not tell which picks went out yesterday, so \"Yesterday's picks\" may be wrong. Ask Paul";
if (at && !SEND) throw new Error("--at only works with --send");
if (at && !/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) throw new Error("--at needs a UK time like 08:00");

/** "2026-12-23" + "08:00" UK time -> ISO in UTC, allowing for BST. */
function ukToIso(date, time) {
  const guess = new Date(`${date}T${time}:00Z`);
  const ukHour = Number(guess.toLocaleTimeString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/London" }));
  const offset = (ukHour - guess.getUTCHours() + 24) % 24; // 0 in winter, 1 in summer
  return new Date(guess.getTime() - offset * 3600000).toISOString();
}

const words = (html) => html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const pick = (html, re) => html.match(re)?.[1]?.replace(/&quot;/g, '"').replace(/&amp;/g, "&") ?? "";

const EDITIONS = [
  // the UK list, plus UK and Ireland people moved from AWeber (no welcome sequence)
  { edition: "uk", lists: [Number(process.env.SENDFOX_LIST_ID), LISTS.aweber] },
  { edition: "intl", lists: [LISTS.international] },
];

const only = arg("edition"); // "uk" or "intl" to make just one
const editions = EDITIONS.filter((e) => !only || e.edition === only);
if (!editions.length) throw new Error("--edition must be uk or intl");
for (const { edition, lists } of EDITIONS) {
  if (!lists.every(Boolean)) throw new Error(`Missing SendFox list id for the ${edition} edition in newsletter/sendfox-lists.js`);
}

async function api(method, path, body) {
  const r = await fetch(`https://api.sendfox.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json", "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`SendFox ${method} ${path}: ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

/** Contact ids on both a UK and an international list: they would get two copies. */
async function onBothLists() {
  const members = async (lists) => {
    const ids = new Set();
    for (const list of lists) {
      for (let page = 1, last = 1; page <= last; page++) {
        const d = await api("GET", `/lists/${list}/contacts?page=${page}`);
        if (!Array.isArray(d.data)) throw new Error(`Could not read the people on list ${list}`);
        for (const c of d.data) if (!c.unsubscribed_at && !c.list_unsubscribed_at) ids.add(c.id);
        last = d.last_page ?? 1;
      }
    }
    return ids;
  };
  const [uk, intl] = [await members(EDITIONS[0].lists), await members(EDITIONS[1].lists)];
  return [...uk].filter((id) => intl.has(id));
}

const titleFor = (d, edition) => `Daily Shortlist ${d} (${edition.toUpperCase()})`;
const gone = (c) => Boolean(c.sent_at || c.scheduled_at);

/** Today's email for one edition, read from the site. */
async function readEmail(edition) {
  const url = `${SITE}/email/daily/${day}-${edition}.html`;
  // Cloudflare can keep an old copy of the plain address for days (seen on
  // 23 Dec 2026: no picks in the copy, picks in the build). A new query string
  // each time gets the current build.
  const res = await fetch(`${url}?fresh=${Date.now()}`, { headers: { "Cache-Control": "no-cache" } });
  if (!res.ok) throw new Error(`${url}: ${res.status}. Has the site built today's email yet?`);
  const age = Number(res.headers.get("age") ?? 0);
  if (age > 60) throw new Error(`${url}: got a stored copy ${age} seconds old, not the current build`);
  // Cloudflare can add its own <script> tags to pages; an email has no use for them.
  let html = (await res.text()).replace(/<script\b[\s\S]*?<\/script>/gi, "");
  // SendFox refuses a broadcast without an unsubscribe link. The page has one
  // (dailyEmail.ts); this covers a build from before it was added.
  if (!html.includes("{{unsubscribe_url}}")) {
    html = html.replace("</body>", '<p style="text-align:center;font-size:12px;"><a href="{{unsubscribe_url}}">Unsubscribe</a></p></body>');
  }
  return {
    url,
    html,
    subject: pick(html, /<title>([^<]*)<\/title>/),
    preview: pick(html, /<meta name="ot-preview" content="([^"]*)"/),
    sendable: pick(html, /<meta name="ot-sendable" content="([^"]*)"/) === "true",
    small: pick(html, /<meta name="ot-small" content="([^"]*)"/) === "true",
    unsure: pick(html, /<meta name="ot-unsure" content="([^"]*)"/) === "true",
  };
}

const campaigns = (await api("GET", "/campaigns")).data ?? []; // newest 100
const dayCampaigns = campaigns.filter((c) => c.title?.startsWith(`Daily Shortlist ${day} (`));
const alreadyOut = dayCampaigns.filter(gone);
/** The send that already covers this edition today. A title that is neither
 *  edition (one email to every list, as on 23 Dec 2026) covers both. */
const outFor = (edition) => alreadyOut.find((c) =>
  c.title === titleFor(day, edition) || !EDITIONS.some((e) => c.title === titleFor(day, e.edition)));

if (CHECK) {
  for (const { edition, lists } of editions) {
    const e = await readEmail(edition);
    let people = 0;
    for (const id of lists) people += Number((await api("GET", `/contacts?count_only=true&filter[in_list_ids][]=${id}`)).count ?? 0);
    console.log(`${edition}: ${e.sendable ? "ready" : "NOTHING TO SEND (no football, no racing)"}, ${people} on the list${lists.length > 1 ? "s" : ""}`);
    if (e.small) console.log("  SMALLER LEAGUES: confirm every fixture and kick-off before drafting");
    if (e.unsure) console.log(`  ${UNSURE}`);
    console.log(`  subject: ${e.subject}\n  preview: ${e.preview}\n  ${e.url}`);
  }
  const both = await onBothLists();
  console.log(both.length ? `ON BOTH LISTS, would get two copies: contacts ${both.join(", ")}` : "nobody is on both lists");
  for (const c of dayCampaigns) console.log(`${day}: campaign ${c.id} ${c.sent_at ? `sent ${c.sent_at}` : c.scheduled_at ? `scheduled ${c.scheduled_at} UTC` : "draft"}`);
  const last = campaigns.find((c) => c.title?.startsWith("Daily Shortlist ") && c.sent_at && !dayCampaigns.includes(c));
  if (last) {
    const lastDay = last.title.slice(16, 26);
    for (const c of campaigns.filter((x) => x.sent_at && x.title?.startsWith(`Daily Shortlist ${lastDay} (`))) {
      console.log(`last send, ${c.title}: ${JSON.stringify(await api("GET", `/campaigns/${c.id}/stats`))}`);
    }
  }
} else if (SEND) {
  const ids = (arg("send") ?? "").split(",").map(Number);
  if (!ids.length || !ids.every((n) => Number.isInteger(n) && n > 0)) throw new Error("--send needs the draft ids, e.g. --send 123,124");
  if (new Set(ids).size !== ids.length) throw new Error("--send has the same id twice");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  if (day !== today) throw new Error(`Only today's email (${today}) can be sent`);
  const when = at && ukToIso(day, at);
  if (when && new Date(when) <= new Date()) throw new Error(`${at} UK has already passed`);
  const both = await onBothLists();
  if (both.length) throw new Error(`On both the UK and international lists, so they would get two copies: contacts ${both.join(", ")}. Take them off one list first`);
  // Check every draft before sending any of them.
  const ready = [];
  for (const id of ids) {
    const c = await api("GET", `/campaigns/${id}`);
    const ed = EDITIONS.find((e) => c.title === titleFor(day, e.edition));
    if (!ed) throw new Error(`Campaign ${id} ("${c.title}") is not a Daily Shortlist draft for ${day}`);
    if (gone(c)) throw new Error(`Campaign ${id} is already sent or scheduled`);
    const other = outFor(ed.edition);
    if (other) throw new Error(`The ${ed.edition} edition for ${day} already went out as campaign ${other.id}`);
    const have = (c.lists ?? []).map((l) => l.id).sort().join();
    if (have !== [...ed.lists].sort().join()) throw new Error(`Campaign ${id} is addressed to lists ${have || "none"}, expected ${ed.lists}`);
    const now = await readEmail(ed.edition);
    if (now.unsure && !RESULTS_OK) throw new Error(UNSURE);
    if (!now.sendable) throw new Error(`The site now says there is nothing to send for ${ed.edition}`);
    if (c.subject !== (ownSubject || now.subject)) {
      throw new Error(ownSubject
        ? `Campaign ${id} has the subject "${c.subject}", not "${ownSubject}"`
        : `The picks changed since the draft (now "${now.subject}"). Make a new draft and check it again`);
    }
    // With his own subject, the subject can't show a changed pick: compare the whole email instead.
    if (ownSubject && words(c.html ?? "") !== words(now.html)) throw new Error(`Campaign ${id} no longer matches the site's email. Make a new draft and check it again`);
    ready.push({ id, edition: ed.edition });
  }
  for (const { id, edition } of ready) {
    if (when) await api("PATCH", `/campaigns/${id}`, { scheduled_at: when });
    else await api("POST", `/campaigns/${id}/send`);
    console.log(`${edition}: campaign ${id} ${when ? `scheduled for ${at} UK` : "sending now"}`);
  }
} else {
  for (const { edition, lists } of editions) {
    const title = titleFor(day, edition);
    const out = outFor(edition);
    if (out) {
      console.log(`${edition}: already sent or scheduled as campaign ${out.id}. Skipped.`);
      continue;
    }
    const { html, subject: siteSubject, preview, sendable, unsure } = await readEmail(edition);
    if (unsure && !RESULTS_OK) throw new Error(UNSURE);
    const subject = ownSubject || siteSubject;
    if (!sendable) {
      console.log(`${edition}: nothing worth sending on ${day} (no football, no racing). Skipped.`);
      continue;
    }
    const body = {
      title,
      subject,
      preview_text: preview,
      html,
      from_name: "OddsTips",
      from_email: "info@oddstips.co.uk",
      lists,
    };
    const old = dayCampaigns.find((c) => c.title === title); // refresh, never a second draft
    const j = old
      ? await api("PATCH", `/campaigns/${old.id}`, body)
      : await api("POST", "/campaigns", { ...body, web_publish: false }); // email first: never on a public SendFox page
    const id = old?.id ?? j.id;
    console.log(`${edition}: ${old ? "refreshed" : "new"} draft ${id}, "${subject}"`);
    console.log(`  https://sendfox.com/dashboard/emails/${id}/edit`);
  }
}
