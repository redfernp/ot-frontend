let goneSetPromise = null;
let pairPromise;
let footballPromise;

async function loadPairs(env, origin) {
  const response = await env.ASSETS.fetch(new URL("/_gone/football-pairs.json",origin));
  if (!response.ok) throw Error("Pair map unavailable");
  return response.json();
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return context.next();
  }

  const url = new URL(request.url);
  if (shouldBypass(url.pathname)) {
    return context.next();
  }

  const path = normalizePath(url.pathname);
  if (path.endsWith("-free-fixed-odds-tip-football-betting-prediction/")) {
    try {
      pairPromise ??= loadPairs(env,url.origin);
      const map = await pairPromise;
      const target = map[path];
      if (target && /^\/[a-z0-9-]+-football-prediction-\d{2}-\d{2}-\d{4}(?:-\d{4})?\/$/.test(target)) {
        url.pathname = target;
        return Response.redirect(url.toString(),301);
      }
    } catch {
      pairPromise = null;
      // Never cache a false 410 during a transient asset failure.
      return new Response(null,{status:503,headers:{"retry-after":"60"}});
    }
  }
  // Removed football categories have their own small list, so league pages
  // never wait for the full tombstone file.
  if (path.startsWith("/football/")) {
    footballPromise ??= loadRemovedFootball(env, url.origin);
    try {
      return (await footballPromise).has(path) ? gone(request) : context.next();
    } catch {
      footballPromise = null;
      return context.next();
    }
  }
  const slug = oneSegmentSlug(url.pathname);
  const goneSet = await loadGoneSet(env, url.origin);

  if (!goneSet.has(path) && (!slug || !goneSet.has(slug))) {
    return context.next();
  }

  return gone(request);
}

async function loadRemovedFootball(env, origin) {
  const response = await env.ASSETS.fetch(new URL("/_gone/football-categories.json", origin));
  if (!response.ok) throw Error("Removed football list unavailable");
  return new Set((await response.json()).paths);
}

function gone(request) {
  return new Response(request.method === "HEAD" ? null : "Gone", {
    status: 410,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

function shouldBypass(pathname) {
  return (
    pathname.startsWith("/_astro/") ||
    pathname.startsWith("/_gone/") ||
    pathname.startsWith("/wp-content/") ||
    pathname === "/favicon.svg" ||
    pathname === "/robots.txt" ||
    pathname.startsWith("/sitemap")
  );
}

function oneSegmentSlug(pathname) {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length !== 1) return "";

  const slug = parts[0];
  if (!slug || slug.includes(".")) return "";

  return slug;
}

function normalizePath(pathname) {
  let value = String(pathname ?? "");
  try {
    if (/^https?:\/\//i.test(value)) {
      value = new URL(value).pathname;
    }
  } catch {
    // Fall through and normalize the original value.
  }

  const clean = `/${value.replace(/^\/+|\/+$/g, "")}/`;
  return clean.replace(/\/+/g, "/");
}

async function loadGoneSet(env, origin) {
  if (!goneSetPromise) {
    goneSetPromise = fetchGoneSet(env, origin).catch(() => new Set());
  }
  return goneSetPromise;
}

async function fetchGoneSet(env, origin) {
  if (!env?.ASSETS?.fetch) {
    return new Set();
  }

  const assetUrl = new URL("/_gone/oddstips-tombstones.json", origin);
  const response = await env.ASSETS.fetch(assetUrl);
  if (!response.ok) {
    return new Set();
  }

  const data = await response.json();
  const gone = new Set();

  if (Array.isArray(data.paths)) {
    for (const path of data.paths) {
      if (typeof path === "string" && path) {
        gone.add(normalizePath(path));
      }
    }
  }

  if (Array.isArray(data.slugs)) {
    for (const slug of data.slugs) {
      if (typeof slug === "string" && slug) {
        gone.add(slug);
        gone.add(normalizePath(`/${slug}/`));
      }
    }
  }

  return gone;
}
