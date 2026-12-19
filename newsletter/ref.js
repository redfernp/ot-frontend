// Subscriber reference codes for email links.
//
// A ref is "<SendFox contact id>.<signature>". It is stored on the contact in
// the SendFox field `ref` and put in every tracked email link, so a click can
// be tied to a subscriber without an email address ever appearing in a URL.
// The signature stops anyone tagging other people's contacts by guessing ids.

const enc = new TextEncoder();

async function signature(id, secret) {
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(String(id))));
  let s = "";
  for (const b of mac.slice(0, 12)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function makeRef(id, secret) {
  return `${id}.${await signature(id, secret)}`;
}

/** The contact id if the ref is genuine, otherwise null. */
export async function readRef(ref, secret) {
  const m = /^(\d{1,12})\.([A-Za-z0-9_-]{16})$/.exec(String(ref || ""));
  if (!m || !secret) return null;
  const expected = await signature(m[1], secret);
  if (expected.length !== m[2].length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ m[2].charCodeAt(i);
  return diff === 0 ? Number(m[1]) : null;
}
