// Re-sends the HTML (and subject/preview) of every automation email to SendFox
// after a template or copy change. Matches emails by automation title and order.
// Run: node --env-file=<path>/.sendfox.env scripts/sendfox-update-emails.mjs
import { SEQUENCES, emailHtml } from "../newsletter/sequences.mjs";
const H = { Authorization: `Bearer ${process.env.SENDFOX_API_TOKEN}`, Accept: "application/json", "Content-Type": "application/json" };
const api = async (method, url, body) => {
  const r = await fetch("https://api.sendfox.com" + url, { method, headers: H, body: body && JSON.stringify(body) });
  const t = await r.text(); if (!r.ok) throw new Error(`${method} ${url} -> ${r.status}: ${t.slice(0, 300)}`);
  await new Promise((res) => setTimeout(res, 1100)); return t ? JSON.parse(t) : null;
};
const list = await api("GET", "/automations");
for (const seq of SEQUENCES) {
  const a = (list.data ?? list).find((x) => x.title === seq.title);
  if (!a) { console.log(`No automation "${seq.title}"`); continue; }
  const full = await api("GET", `/automations/${a.id}`);
  const items = full.automation_items.filter((i) => i.type === "email").sort((x, y) => x.send_order - y.send_order);
  for (const [n, email] of seq.emails.entries()) {
    const item = items[n]; if (!item) { console.log(`  missing email ${n + 1}`); continue; }
    await api("PATCH", `/automation-emails/${item.id}`, { subject: email.subject, preview_text: email.preview, html: emailHtml(email, seq) });
    console.log(`  updated ${seq.title} ${n + 1}: ${email.subject}`);
  }
}
