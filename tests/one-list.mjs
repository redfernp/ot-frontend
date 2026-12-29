// node tests/one-list.mjs
import assert from "node:assert/strict";
import { onRequestPost as form } from "../functions/api/subscribe.js";
import { onRequestPost as popup } from "../functions/api/convertbox.js";

const env = { SENDFOX_API_TOKEN: "t", SENDFOX_LIST_ID: "689915", NEWSLETTER_LINK_SECRET: "s" };
const UK = 689915, INTL = 695796, AWEBER = 696133, TAG = 8817;

async function signup(handler, country, { removeStatus = 200, query = "" } = {}) {
  const calls = [], jobs = [];
  globalThis.fetch = async (url, o = {}) => {
    const path = String(url).replace("https://api.sendfox.com", "");
    calls.push({ path, method: o.method, body: o.body && JSON.parse(o.body) });
    if (o.method === "DELETE") return Response.json({}, { status: removeStatus });
    return Response.json({ id: 7 });
  };
  const request = new Request("https://x.test/api" + query, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email: "a@example.com", consent: "yes", ...(handler === popup && { country }) }),
  });
  Object.defineProperty(request, "cf", { value: { country: handler === popup ? "US" : country } });
  const res = await handler({ request, env, waitUntil: (p) => jobs.push(p) });
  await Promise.all(jobs);
  assert.equal(res.status, 200);
  return { added: calls.find((c) => c.path === "/contacts").body, removed: calls.filter((c) => c.method === "DELETE").map((c) => c.path).sort() };
}
const offUk = [`/lists/${UK}/contacts/7`, `/lists/${AWEBER}/contacts/7`].sort();
const offIntl = [`/lists/${INTL}/contacts/7`, `/contacts/7/tags/${TAG}`].sort();

for (const [name, handler] of [["form", form], ["popup", popup]]) {
  for (const cc of ["GB", "IE"]) {
    const r = await signup(handler, cc);
    assert.deepEqual(r.added.lists, [UK], `${name} ${cc}`);
    assert.equal(r.added.contact_tags, undefined);
    assert.deepEqual(r.removed, offIntl, `${name} ${cc}: off international`);
  }
  for (const cc of ["KE", "T1", "XX", "unknown", ""]) {
    const r = await signup(handler, cc);
    assert.deepEqual(r.added.lists, [INTL], `${name} ${cc || "(blank)"}`);
    assert.deepEqual(r.added.contact_tags, [TAG]);
    assert.deepEqual(r.removed, offUk, `${name} ${cc || "(blank)"}: off UK`);
  }
  for (const s of [403, 500]) await signup(handler, "GB", { removeStatus: s }); // never blocks a signup
}
assert.deepEqual((await signup(popup, "", { query: "?region=uk" })).added.lists, [INTL], "old webhook setting is ignored");
console.log("one-list: all passed");
