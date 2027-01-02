// The last good answer to each Tissue Hub request, kept on disk between builds. When the hub cannot
// be reached (an outage, or its database at the free plan's daily limit) the build uses these, so the
// racing tips stay up. Nothing older than 3 days is used: better no tips than old ones.
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DAY = 86_400_000;
const MAX_AGE = 3 * DAY;

const file = (dir: string, path: string) => join(dir, createHash("sha1").update(path).digest("hex") + ".json");

/** Keep a good answer. A build never fails because this did. */
export function saveBackup(dir: string, path: string, data: unknown, now = Date.now()) {
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file(dir, path), JSON.stringify({ path, savedAt: now, data }));
  } catch (e) { console.warn(`[hub backup] not saved: ${(e as Error).message}`); }
}

/** The last good answer, or null when there is none young enough. Races already run are not "upcoming". */
export function readBackup(dir: string, path: string, today: string, now = Date.now()): { data: any; savedAt: number } | null {
  try {
    const { path: saved, savedAt, data } = JSON.parse(readFileSync(file(dir, path), "utf8"));
    if (saved !== path || !(now - savedAt <= MAX_AGE)) return null;
    if (Array.isArray(data?.upcoming)) data.upcoming = data.upcoming.filter((tip: { date: string }) => tip.date >= today);
    return { data, savedAt };
  } catch { return null; }
}

/** Delete copies too old to use. */
export function tidyBackups(dir: string, now = Date.now()) {
  try {
    for (const name of readdirSync(dir)) if (now - statSync(join(dir, name)).mtimeMs > 7 * DAY) rmSync(join(dir, name));
  } catch { /* no folder yet */ }
}
