// Which picks did we really email? Each pick's link in the Daily Shortlist carries
// a code (&k=), and SendFox keeps every email it sent, so the next day's build reads
// the codes back. Nobody has to record the picks by hand.
//
// An entry in sent-picks.js still wins: use it to correct a day.

const ROLES = ["lead", "banker", "acca", "builder"];

/** Code for a football pick's link, e.g. "banker.t_8566232_goals_3p5_under". */
export const pickCode = (role, id) => `${role}.${id}`;

/** Code for the racing pick's link: time, course and horse. */
export const racingCode = ({ time, course, horse }) =>
  `nap.${[time, course, horse].map((s) => encodeURIComponent(s).replace(/[.'()*!~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join(".")}`;

/** The picks in one email's HTML, in the same shape as sent-picks.js, or null if it carries no codes. */
export function picksInEmail(html) {
  const out = {};
  for (const [, code] of String(html ?? "").matchAll(/[?&](?:amp;)?k=([^"'&#\s]+)/g)) {
    const [role, ...rest] = code.split(".");
    if (role === "nap" && rest.length === 3) {
      const [time, course, horse] = rest.map(decodeURIComponent);
      out.racing = { time, course, horse };
    } else if (ROLES.includes(role) && /^t_\w+$/.test(rest.join("."))) {
      if (role === "acca") out.acca = [...new Set([...(out.acca ?? []), rest[0]])];
      else out[role] = rest[0];
    }
  }
  return Object.keys(out).length ? out : null;
}

/** From SendFox's campaign list: was that day's email sent, and with which picks? */
export function sentOn(campaigns, day) {
  const sent = campaigns.filter((c) => c.sent_at && c.title?.startsWith(`Daily Shortlist ${day} (`));
  return { sent: sent.length > 0, picks: sent.map((c) => picksInEmail(c.html)).find(Boolean) ?? null };
}

let list; // one request per build
/** Newest SendFox emails, or null when they can't be read (no key, SendFox down). Never throws. */
export function sendfoxCampaigns(token = process.env.SENDFOX_API_TOKEN) {
  if (!token) {
    console.warn("[daily email] no SENDFOX_API_TOKEN: can't read sent emails");
    return Promise.resolve(null);
  }
  return (list ??= fetch("https://api.sendfox.com/campaigns", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  }).then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    const { data } = await r.json();
    if (!Array.isArray(data)) throw new Error("no list of emails");
    console.log(`[daily email] read ${data.length} emails from SendFox`);
    return data;
  }).catch((err) => {
    console.warn(`[daily email] could not read sent emails from SendFox: ${err.message}`);
    return null;
  }));
}
