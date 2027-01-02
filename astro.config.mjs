import { publicCopyCheck } from "./scripts/public-copy.mjs";
import { resolveCategoryRedirects, moves, prepareFootball, priorPairs, goneFootballPaths, dropRemovedRedirects } from "./scripts/football-build.mjs";
import { oldTip } from "./src/lib/footballRoutes.mjs";
let pairs = {};
import { defineConfig, envField } from "astro/config";
import sitemap from "@astrojs/sitemap";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// astro.config.mjs runs before Astro's astro:env module reads the .env file,
// so process.env.WPGRAPHQL_ENDPOINT is not set yet when our build:start hook
// fires. Load .env manually here so the snapshot prefetch can fetch the
// snapshot during the build. Has no effect in CI/CF Pages where env vars are
// already injected before node starts.
try {
  const envPath = path.join(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!(key in process.env)) process.env[key] = value;
    }
  }
} catch {
  // Silent: the hook handles missing env gracefully.
}

// Mutable container populated by the snapshot-prefetch integration at
// astro:build:start, then read by the sitemap integration's filter/serialize
// callbacks at astro:build:done. Plain module-level state because both run in
// the same Node process inside the same build.
const sitemapData = {
  // URI paths (with trailing slash) that should be excluded from the sitemap
  // because Yoast marks them noindex.
  noindexUris: new Set(),
  // URI path -> ISO date string. Used as the <lastmod> for that URL.
  lastmodByUri: new Map(),
  // Build output folder, set at astro:build:done just before the sitemap runs.
  distDir: null,
};

// Football league pages decide their own indexing at render time: an empty
// league page with no repo SEO text is noindex, and a page with repo text is
// indexable even when Yoast marks its category noindex (Paul, 22 December
// 2026). Rather than copy that rule here, the sitemap reads what the page was
// built with. Returns "noindex", "league-text" (indexable, repo text) or null.
function builtFootballIndexing(pathname) {
  if (!sitemapData.distDir || !pathname.startsWith("/football/")) return null;
  const file = path.join(sitemapData.distDir, decodeURIComponent(pathname), "index.html");
  try {
    const html = fs.readFileSync(file, "utf8");
    if (/<meta name="robots" content="noindex/.test(html.slice(0, 20000))) return "noindex";
    if (html.includes('data-league-seo="repo"')) return "league-text";
    return null;
  } catch {
    return null;
  }
}

const builtPagesForSitemap = {
  name: "built-pages-for-sitemap",
  hooks: {
    "astro:build:done": ({ dir }) => {
      sitemapData.distDir = fileURLToPath(dir);
    },
  },
};

const emptyTombstonesJson = JSON.stringify({
  generatedAt: null,
  count: 0,
  paths: [],
  slugs: [],
});

let tombstonesJson = emptyTombstonesJson;
// slug -> address of each football league page this build keeps.
const footballUris = new Map();
let goneFootball = [];

// Pages Functions count against the Workers request quota. The tombstone
// function must not run for every static pageview, so each build replaces the
// broad public/_routes.json fallback with compact month/sport patterns derived
// from the tombstones packaged into that deployment.
const TOMBSTONE_PATH_PATTERN =
  /-(\d{2})-(\d{2})-(\d{4})-free-fixed-odds-tip-([a-z0-9-]+)-betting-prediction\/?$/i;
const MAX_FUNCTION_ROUTE_RULES = 100;
const MAX_FUNCTION_ROUTE_LENGTH = 100;

function buildTombstoneRoutesJson(rawTombstonesJson) {
  let parsed;
  try {
    parsed = JSON.parse(rawTombstonesJson);
  } catch {
    throw new Error("Cannot build Function routes from invalid tombstone JSON.");
  }

  const paths = Array.isArray(parsed.paths) ? parsed.paths : [];
  if (paths.length === 0 && !Object.keys(pairs).length) {
    return JSON.stringify(
      { version: 1, include: ["/api/*", "/e/*"], exclude: [] },
      null,
      2,
    );
  }

  // Newsletter signup (functions/api/subscribe.js) and the email click
  // tracker (functions/e/[door].js) always need their Functions.
  const include = new Set(["/api/*", "/e/*"]);
  // One rule covers the permanent archive across all months and years.
  if (Object.keys(pairs).length) include.add("/*-free-fixed-odds-tip-football-betting-prediction*");
  for (const path of paths) {
    const match = String(path).match(TOMBSTONE_PATH_PATTERN);
    if (!match) {
      throw new Error(`Unsupported tombstone URL format: ${path}`);
    }

    const [, , month, year, sport] = match;
    if (sport === "football" && Object.keys(pairs).length) continue;
    const rule =
      `/*-*-${month}-${year}-free-fixed-odds-tip-${sport}-betting-prediction*`;
    if (rule.length > MAX_FUNCTION_ROUTE_LENGTH) {
      throw new Error(`Generated Function route exceeds 100 characters: ${rule}`);
    }
    include.add(rule);
  }

  if (include.size > MAX_FUNCTION_ROUTE_RULES) {
    throw new Error(`Generated ${include.size} Function routes; Cloudflare permits 100.`);
  }

  // Football category URLs also run the Function, for the 410s. The pages
  // readers use most skip it, so they never count against the quota.
  include.add("/football/*");
  const registry = JSON.parse(fs.readFileSync("engine/data/leagues.json", "utf8"));
  const exclude = ["/football/", ...new Set(registry.tierRules.flatMap(rule => rule.categories).map(slug => footballUris.get(slug)).filter(Boolean))]
    .slice(0, Math.max(0, MAX_FUNCTION_ROUTE_RULES - include.size - 5));
  if (include.size + exclude.length > MAX_FUNCTION_ROUTE_RULES) {
    throw new Error("Too many Function routes; Cloudflare permits 100.");
  }

  return JSON.stringify({ version: 1, include: [...include], exclude }, null, 2);
}

// (broken mojibake URI -> clean ASCII URI). paul365 stores some slugs with
// the fingerprint `a%c2%XX` from a known UTF-8/Latin-1 encoding bug; the
// snapshot prefetch detects them and we emit 301 redirects in
// dist/_redirects at build:done so Google's existing index of mangled URLs
// has a clean redirect target. Static pages get built at the cleaned URI
// by the snapshot loader in src/lib/snapshot.ts; this map is purely for
// the legacy-URL redirect side.
const mojibakeRedirects = new Map();

// Per-byte ASCII transliteration for the trailing %c2%XX of each mojibake
// pair. Must stay in sync with src/lib/slugSanitize.ts -- if they diverge,
// dist/_redirects will redirect to a URL that doesn't exist in the build.
const MOJIBAKE_TRAILING_TO_ASCII = {
  a0: "a", a1: "a", a2: "a", a3: "a", a4: "a", a5: "a",
  a6: "ae", a7: "c", a8: "e", a9: "e", aa: "e", ab: "e",
  ac: "i", ad: "i", ae: "i", af: "i",
  b0: "d", b1: "n",
  b2: "o", b3: "o", b4: "o", b5: "o", b6: "o", b8: "o",
  b9: "u", ba: "u", bb: "u", bc: "u",
  bd: "y", bf: "y",
};
const MOJIBAKE_PATTERN_GLOBAL = /a%c2%([a-f0-9]{2})/gi;
function cleanMojibakeUri(uri) {
  return uri.replace(MOJIBAKE_PATTERN_GLOBAL, (match, hex) => {
    const ascii = MOJIBAKE_TRAILING_TO_ASCII[hex.toLowerCase()];
    return ascii ?? match;
  });
}

function normalizeUri(path) {
  if (!path) return "";
  return path.endsWith("/") ? path : path + "/";
}

function userAgentHeader() {
  return {
    "User-Agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  };
}

function snapshotAuthHeader() {
  const user = process.env.WP_BASIC_AUTH_USER;
  const password = process.env.WP_BASIC_AUTH_PASSWORD;
  if (!user || !password) return {};
  return {
    Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`,
  };
}

function uploadJsonUrl(filename) {
  const wpEndpoint = process.env.WPGRAPHQL_ENDPOINT;
  if (!wpEndpoint) return null;

  try {
    const url = new URL(wpEndpoint);
    url.pathname = `/wp-content/uploads/${filename}`;
    url.search = "";
    return url;
  } catch {
    return null;
  }
}

// Custom integration that fetches the snapshot once at build start and
// populates sitemapData. The sitemap integration's callbacks (defined below)
// reference sitemapData via closure, so by the time they run at build:done the
// data is already there.
//
// The build stages the projected snapshot for src/lib/snapshot.ts. This file is
// a .mjs config, and importing TS modules from here is awkward. A second
// snapshot fetch costs ~1s on a ~40s build; acceptable.
const snapshotPrefetchForSitemap = {
  name: "snapshot-prefetch-for-sitemap",
  hooks: {
    "astro:build:start": async () => {
      const wpEndpoint = process.env.WPGRAPHQL_ENDPOINT;
      pairs = await priorPairs(process.env.CF_PAGES === "1");
      process.env.OT_PAIR_FILE = path.resolve(".astro/football-pairs.json");
      fs.mkdirSync(".astro", { recursive:true });
      fs.writeFileSync(process.env.OT_PAIR_FILE, JSON.stringify(pairs));
      if (!wpEndpoint) {
        console.warn(
          "[sitemap] No WPGRAPHQL_ENDPOINT; sitemap will not filter noindex URIs or set lastmod.",
        );
        return;
      }

      let url;
      try {
        url = new URL(wpEndpoint);
        url.pathname = "/wp-content/uploads/tips-snapshot.json";
        url.search = "";
      } catch {
        throw Error("Invalid snapshot URL");
      }

      const fetchUrl = `${url.toString()}?cb=${Date.now()}`;

      try {
        const res = await fetch(fetchUrl, {
          headers: {
            Accept: "application/json",
            ...snapshotAuthHeader(),
            // Same UA as src/lib/snapshot.ts to dodge Imunify360 bot challenges.
            ...userAgentHeader(),
          },
        });
        if (!res.ok) {
          throw Error("Snapshot fetch failed: "+res.status);
        }
        const snap = await res.json();
        const result = prepareFootball(snap,pairs);
        pairs = result.pairs;
        for (const c of snap.categories) if (/^\/football\/[^/]+\/[^/]+\/$/.test(c.uri)) footballUris.set(c.slug,c.uri);
        goneFootball = goneFootballPaths(fs.readFileSync("public/_redirects","utf8"));
        fs.writeFileSync(process.env.OT_PAIR_FILE,JSON.stringify(pairs));
        // Render the identical snapshot used for pairing and sitemap metadata.
        process.env.OT_SNAPSHOT_FILE = path.resolve(".astro/football-snapshot.json");
        fs.writeFileSync(process.env.OT_SNAPSHOT_FILE,JSON.stringify(snap));
        for (const source of Object.keys(pairs)) sitemapData.noindexUris.add(source);
        // Old-format football tip posts are noindex (Paul, 21 December 2026):
        // keep them out of the sitemap too, so both signals agree.
        for (const post of snap.posts ?? []) if (oldTip.test(post.uri ?? "")) sitemapData.noindexUris.add(post.uri);
        for (const [from,to] of Object.entries(moves)) mojibakeRedirects.set(from,to);
        console.log("[football] Permanent pairs:",Object.keys(pairs).length);

        // Helper: record a mojibake (broken raw URI -> clean URI) pair and
        // return the clean URI to use for downstream sitemap bookkeeping.
        // src/lib/snapshot.ts does the same cleanup at runtime so static
        // pages are built at the clean URI; the redirect lets Google's
        // existing index of mangled URLs land at the right place.
        function recordAndClean(rawUri) {
          if (!rawUri) return rawUri;
          if (!/a%c2%[a-f0-9]{2}/i.test(rawUri)) return rawUri;
          const clean = cleanMojibakeUri(rawUri);
          if (clean !== rawUri) {
            mojibakeRedirects.set(normalizeUri(rawUri), normalizeUri(clean));
          }
          return clean;
        }

        // Categories: collect noindex URIs. No lastmod (no publish date on a
        // taxonomy term, and build-time fallback is fine for archives).
        for (const cat of snap.categories ?? []) {
          const cleanUri = recordAndClean(cat.uri);
          if (cat?.seo?.noindex) sitemapData.noindexUris.add(normalizeUri(cleanUri));
        }
        // Posts: use post_modified_gmt as lastmod. Sitemaps.org defines
        // <lastmod> as "the date of last modification of the file", so this
        // is the semantically correct field. For tip posts written once by
        // the paul365 cron and never edited it equals post.date anyway, but
        // if anything ever gets edited Google sees a real recrawl signal.
        // Explicitly NOT eventStart (fixture kickoff would push lastmod into
        // the future for upcoming matches and is invalid per the spec).
        for (const post of snap.posts ?? []) {
          const uri = normalizeUri(recordAndClean(post.uri));
          if (post?.seo?.noindex) sitemapData.noindexUris.add(uri);
          if (post.modified) sitemapData.lastmodByUri.set(uri, post.modified);
        }
        // Pages: snapshot only carries `modified` (no publish date), which is
        // the best available proxy for evergreen pages that get edited but
        // not re-published.
        for (const page of snap.pages ?? []) {
          const uri = normalizeUri(recordAndClean(page.uri));
          if (page?.seo?.noindex) sitemapData.noindexUris.add(uri);
          if (page.modified) sitemapData.lastmodByUri.set(uri, page.modified);
        }

        console.log(
          `[sitemap] Prefetched snapshot: ${sitemapData.noindexUris.size} noindex URIs to exclude, ${sitemapData.lastmodByUri.size} URIs with lastmod, ${mojibakeRedirects.size} legacy redirects pending.`,
        );
      } catch (err) {
        throw new Error("Football snapshot preparation failed", {cause:err});
      }
    },
    // After the build completes, append the legacy-URL 301s to dist/_redirects
    // so CF Pages picks them up on deploy. We append (don't rewrite) so the
    // public/_redirects entries (hand-written: William Hill, /wp-content/*,
    // legacy paths) survive.
    "astro:build:done": async ({ dir, logger }) => {
      if (mojibakeRedirects.size === 0) {
        logger?.info?.("[redirects] No mojibake redirects to emit.");
        return;
      }
      try {
        const { default: fs } = await import("node:fs/promises");
        const { fileURLToPath } = await import("node:url");
        const { join } = await import("node:path");
        const outDir = typeof dir === "string" ? dir : fileURLToPath(dir);
        const redirectsPath = join(outDir, "_redirects");
        let existing = "";
        try {
          existing = await fs.readFile(redirectsPath, "utf8");
        } catch {
          // No public/_redirects in the build output; we'll create one.
        }
        const lines = [];
        lines.push("");
        lines.push("# Reviewed football category moves and legacy encoding fixes.");
        lines.push("# paul365 stored some slugs with the `a%c2%XX` encoding bug;");
        lines.push("# src/lib/snapshot.ts cleans them on load so static pages are");
        lines.push("# built at clean URIs, and these 301s point Google's existing");
        lines.push("# index of mangled URLs at the clean equivalents.");
        for (const [from, to] of mojibakeRedirects) {
          lines.push(`${from} ${to} 301`);
        }
        // Write these rules ABOVE the hand-written public/_redirects rules.
        // When they were appended below, Cloudflare Pages ignored every rule
        // after the hand-written block and all category moves 404'd. Above
        // it, both sets work (verified on preview deployments, 19 December 2026).
        let next = lines.join("\n").replace(/^\n/, "") + "\n\n" + existing;
        if (process.env.OT_SNAPSHOT_FILE) {
          next = resolveCategoryRedirects(outDir, dropRemovedRedirects(next), logger);
        }
        const count = next.split(/\r?\n/).filter(line => /^\s*\//.test(line) && !line.split(/\s+/)[0].includes("*")).length;
        if (count > 2000) throw Error("Too many static redirects: "+count);
        console.log("[redirects] Static rules:",count);
        await fs.writeFile(redirectsPath, next, "utf8");
        logger?.info?.(`[redirects] Wrote ${mojibakeRedirects.size} legacy 301s to ${redirectsPath}.`);
      } catch (err) {
        throw new Error("Redirect generation failed", {cause:err});
      }
    },
  },
};

const tombstonePrefetchForFunctions = {
  name: "tombstone-prefetch-for-functions",
  hooks: {
    "astro:build:start": async () => {
      const url = uploadJsonUrl("oddstips-tombstones.json");
      if (!url) {
        console.warn("[tombstones] No WPGRAPHQL_ENDPOINT; writing empty tombstone list.");
        tombstonesJson = emptyTombstonesJson;
        return;
      }

      const fetchUrl = `${url.toString()}?cb=${Date.now()}`;
      try {
        const res = await fetch(fetchUrl, {
          headers: {
            Accept: "application/json",
            ...snapshotAuthHeader(),
            ...userAgentHeader(),
          },
        });

        if (!res.ok) {
          console.warn(`[tombstones] Fetch returned HTTP ${res.status}; writing empty tombstone list.`);
          tombstonesJson = emptyTombstonesJson;
          return;
        }

        const text = await res.text();
        const parsed = JSON.parse(text);
        const paths = Array.isArray(parsed.paths) ? parsed.paths : [];
        const slugs = Array.isArray(parsed.slugs) ? parsed.slugs : [];
        tombstonesJson = JSON.stringify({
          generatedAt: parsed.generatedAt ?? null,
          count: Number.isFinite(Number(parsed.count)) ? Number(parsed.count) : paths.length,
          paths,
          slugs,
        });
        console.log(`[tombstones] Prefetched ${paths.length} tombstone paths.`);
      } catch (err) {
        console.warn("[tombstones] Fetch failed; writing empty tombstone list:", err);
        tombstonesJson = emptyTombstonesJson;
      }
    },
    "astro:build:done": async ({ dir, logger }) => {
      try {
        const { default: fs } = await import("node:fs/promises");
        const { fileURLToPath } = await import("node:url");
        const { join } = await import("node:path");
        const outDir = typeof dir === "string" ? dir : fileURLToPath(dir);
        const goneDir = join(outDir, "_gone");
        const tombstonesPath = join(goneDir, "oddstips-tombstones.json");
        const routesPath = join(outDir, "_routes.json");
        await fs.mkdir(goneDir, { recursive: true });
        for (const destination of Object.values(pairs)) {
          await fs.access(join(outDir,destination,"index.html"));
        }
        if (process.env.OT_SNAPSHOT_FILE) {
          await fs.unlink(process.env.OT_SNAPSHOT_FILE);
        }
        await fs.writeFile(join(goneDir,"football-pairs.json"),JSON.stringify(pairs),"utf8");
        await fs.writeFile(tombstonesPath, tombstonesJson, "utf8");
        await fs.writeFile(join(goneDir,"football-categories.json"),JSON.stringify({paths:goneFootball}),"utf8");
        const routesJson = buildTombstoneRoutesJson(tombstonesJson);
        await fs.writeFile(routesPath, routesJson, "utf8");
        logger?.info?.(`[tombstones] Wrote tombstone JSON to ${tombstonesPath}.`);
        logger?.info?.(`[tombstones] Wrote scoped Function routes to ${routesPath}.`);
      } catch (err) {
        // Fail the build: silently falling back to public/_routes.json would
        // reintroduce broad Function invocations and the daily quota problem.
        throw new Error(`[tombstones] Failed to write deployment files: ${err}`);
      }
    },
  },
};

// Fully static build: every WP-backed URL (category, tip post, page) is
// prerendered at build time by [...path].astro's getStaticPaths. Output is
// static HTML; the only Pages Function is a lightweight 410 tombstone check
// that reads build-packaged JSON, never live WordPress. The 2GB Cloudways WP
// backend cannot reliably serve worker queries on cache miss, so we front-load
// all WP work into the build and serve static HTML to visitors.
//
// Removed the @astrojs/cloudflare adapter: it was auto-generating a
// _routes.json file that excluded individual static paths from the Worker,
// and some tip-post slugs exceed CF's 100-char-per-route limit, breaking the
// deploy. With no adapter and no SSR routes, CF Pages serves files statically
// except for the manual tombstone Function route.
//
// If we ever need SSR back (e.g. for a form endpoint), re-add the adapter
// but configure routesStrategy: "include" with manual route patterns short
// enough to fit the 100-char limit.
//
// Trade-off: tips published between builds aren't visible until the next
// build. Schedule hourly CF Pages rebuilds via external cron + webhook to
// keep freshness within one hour.
//
// Env schema (Astro 5): declares every env var the app touches so values
// reach the build process via astro:env/server imports. All vars are
// access:"public" so they bake into static output at build time.
export default defineConfig({
  output: "static",
  site: "https://www.oddstips.co.uk",
  // Auto-generated sitemap. Picks up every prerendered URL from the build and
  // writes /sitemap-index.xml plus /sitemap-0.xml (paginated automatically once
  // we cross 45k URLs, which we won't anytime soon).
  //
  // Exclusions:
  //   - /go/* affiliate cloaks (pattern match)
  //   - Any URI flagged seo.noindex in the snapshot (Yoast per-item or global
  //     content-type setting). The snapshotPrefetchForSitemap integration loads
  //     these at build start; the filter below reads from that.
  //
  // Lastmod:
  //   - Posts: their post_modified_gmt (snapshot.posts[].modified). Explicitly
  //     NOT eventStart (fixture kickoff would push lastmod into the future for
  //     upcoming matches, invalid per sitemap spec).
  //   - Pages: their modified date.
  //   - Categories and everything else: omitted, defaults to build time.
  //
  // Both integrations must coexist in the correct order: snapshotPrefetch
  // FIRST so its astro:build:start hook populates sitemapData before
  // sitemap's astro:build:done runs.
  integrations: [
    snapshotPrefetchForSitemap,
    tombstonePrefetchForFunctions,
    publicCopyCheck,
    builtPagesForSitemap,
    sitemap({
      filter: (page) => {
        try {
          const url = new URL(page);
          if (url.pathname.startsWith("/go/")) return false;
          // Daily Shortlist email builds (noindex, read by scripts/sendfox-daily.mjs).
          if (url.pathname.startsWith("/email/")) return false;
          // Newsletter pages (noindex): thank-you, Betfred bridge, preferences.
          if (["/thanks-signing-football-tips-newsletter/", "/betfred-offer/", "/email-preferences-saved/", "/still-on-the-list/", "/confirm-subscription/"]
            .includes(url.pathname)) return false;
          // Date-rail fragments and noindex pagination (hub and categories).
          if (url.pathname.startsWith("/data/")) return false;
          if (/\/page\/\d+\/?$/.test(url.pathname)) return false;
          const built = builtFootballIndexing(url.pathname);
          if (built === "noindex") return false;
          if (built === "league-text") return true;
          if (sitemapData.noindexUris.has(normalizeUri(url.pathname))) return false;
          return true;
        } catch {
          return true;
        }
      },
      serialize: (item) => {
        try {
          const pathname = normalizeUri(new URL(item.url).pathname);
          const lastmod = sitemapData.lastmodByUri.get(pathname);
          if (lastmod) {
            item.lastmod = lastmod;
          }
        } catch {
          // ignore; default lastmod (build time) stays
        }
        return item;
      },
    }),
  ],
  env: {
    schema: {
      WPGRAPHQL_ENDPOINT: envField.string({
        context: "server",
        access: "public",
        optional: true,
        default: "",
      }),
      WP_BASIC_AUTH_USER: envField.string({
        context: "server",
        access: "public",
        optional: true,
        default: "",
      }),
      WP_BASIC_AUTH_PASSWORD: envField.string({
        context: "server",
        access: "public",
        optional: true,
        default: "",
      }),
      PUBLIC_SITE_URL: envField.string({
        context: "server",
        access: "public",
        optional: true,
        default: "https://www.oddstips.co.uk",
      }),
      PUBLIC_GA4_ID: envField.string({
        context: "server",
        access: "public",
        optional: true,
        default: "",
      }),
    },
  },
});
