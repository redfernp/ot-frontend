// Clear Cloudflare's cache for oddstips.co.uk, so visitors get the latest build
// straight away instead of a copy up to 4 hours old.
//
//   node --env-file=../.cloudflare-oddstips.env scripts/purge-cache.mjs          everything
//   node --env-file=../.cloudflare-oddstips.env scripts/purge-cache.mjs / /horse-racing-tips/   just these pages
//
// Env: CF_PURGE_TOKEN, an API token on the OddsTips Cloudflare account with
// Zone > Cache Purge > Purge for oddstips.co.uk (and Zone > Zone > Read).
const TOKEN = process.env.CF_PURGE_TOKEN;
if (!TOKEN) throw new Error("CF_PURGE_TOKEN is not set (use --env-file=../.cloudflare-oddstips.env)");
const H = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };
const api = async (path, init) => {
  const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, { headers: H, ...init });
  const j = await r.json().catch(() => ({}));
  if (!j.success) throw new Error(`${path}: ${r.status} ${JSON.stringify(j.errors ?? j).slice(0, 300)}`);
  return j.result;
};

const [zone] = await api("/zones?name=oddstips.co.uk");
if (!zone) throw new Error("This token can't see the oddstips.co.uk zone");

const paths = process.argv.slice(2);
const body = paths.length
  ? { files: paths.flatMap((p) => ["https://www.oddstips.co.uk", "https://oddstips.co.uk"].map((o) => o + (p.startsWith("/") ? p : `/${p}`))) }
  : { purge_everything: true };
await api(`/zones/${zone.id}/purge_cache`, { method: "POST", body: JSON.stringify(body) });
console.log(paths.length ? `Cleared ${paths.length} page(s) from the cache.` : "Cleared the whole oddstips.co.uk cache.");
