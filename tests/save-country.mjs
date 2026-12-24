// node tests/save-country.mjs
import assert from "node:assert/strict";
import { onRequestGet } from "../functions/e/[door].js";
import { clickCountry } from "../newsletter/save-country.js";
import { makeRef } from "../newsletter/ref.js";

assert.equal(clickCountry({ country: "GB", asOrganization: "British Telecommunications PLC" }), "GB");
assert.equal(clickCountry({ country: "US", asOrganization: "Microsoft Corporation" }), "");
assert.equal(clickCountry({ country: "T1" }), "");
assert.equal(clickCountry(undefined), "");

const secret = "test-secret";
const good = await makeRef(123, secret);
async function click({ door = "banker", ref = good, cf = { country: "GB" }, fields = [], down = false }) {
  const calls = [], jobs = [];
  globalThis.fetch = async (url, o = {}) => {
    calls.push({ url: String(url), method: o.method || "GET", body: o.body && JSON.parse(o.body) });
    if (down) return new Response("", { status: 500 });
    return Response.json(String(url).endsWith("/tags") ? [] : { id: 123, contact_fields: fields });
  };
  const request = new Request(`https://x.test/e/${door}/?r=${ref}`);
  Object.defineProperty(request, "cf", { value: cf });
  const res = await onRequestGet({ request, params: { door }, env: { SENDFOX_API_TOKEN: "t", NEWSLETTER_LINK_SECRET: secret }, waitUntil: (p) => jobs.push(p) });
  await Promise.all(jobs);
  assert.equal(res.status, 302);
  return { calls, patch: calls.find((c) => c.method === "PATCH") };
}
const saved = [{ name: "country", value: "GB" }];

assert.deepEqual((await click({})).patch?.body, { contact_fields: saved }, "blank country is filled");
assert.ok((await click({ door: "football" })).patch, "works on links with no tag");
assert.ok((await click({ fields: [{ name: "country", value: null }] })).patch, "null counts as blank");
assert.equal((await click({ fields: [{ name: "country", value: "KE" }] })).patch, undefined, "known country is kept");
assert.equal((await click({ cf: { country: "US", asOrganization: "Amazon.com" } })).patch, undefined, "scanner ignored");
assert.equal((await click({ ref: "123.AAAAAAAAAAAAAAAA" })).calls.length, 0, "forged ref does nothing");
assert.equal((await click({ down: true })).patch, undefined, "SendFox down: reader still redirected");
const abroad = await click({ door: "offer", cf: { country: "NG" } });
assert.ok(abroad.patch && !abroad.calls.some((c) => c.url.includes("/tags")), "abroad: country saved, no Betfred tag");
console.log("save-country: all passed");
