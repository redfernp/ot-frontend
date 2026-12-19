// Reads what the tip engine wrote into engine/data: bankers and bet builders.
// The engine commits its JSON into this repo, so there is no runtime fetch and
// no WordPress in the path. A commit by the engine is what triggers the build.
import { assignPaths } from "./footballRoutes.mjs";
import { coreBet } from "./coreBets";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Resolved from this file, not from process.cwd(). The dev server is launched
// with --root from another directory, so cwd is not the project root and a
// cwd-relative path silently finds nothing and renders the empty state.
const ENGINE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..", "..", "engine", "data",
);

export type BankerTip = {
  id: string;
  role?: string;
  /** The one countable fact behind the pick, or null when the feed could not
   *  support one. Never a generated reason that is not tied to a number. */
  stat_line?: string | null;
  price_source?: string;
  match_id: number;
  competition: string;
  home: string;
  away: string;
  kickoff: string;
  market: string;
  selection: string;
  line: number | null;
  price: number;
  model_prob: number;
  evidence: string;
  status: string;
  result: string | null;
  profit: number | null;
};

export type RecordBucket = {
  tips: number; won: number; lost: number; void: number; pending: number;
  settled: number; staked: number; profit: number;
  strike_rate: number | null; roi: number | null;
};

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

/** The next day that has bankers, today first. Returns null before the engine
 *  has run, which is the state at launch, so the page must cope with it. */
export function latestBankers(): { date: string; bankers: BankerTip[] } | null {
  const dir = path.join(ENGINE, "banker");
  if (!fs.existsSync(dir)) return null;
  const today = new Date().toISOString().slice(0, 10);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const upcoming = files.filter((f) => f.slice(0, 10) >= today);
  const pick = upcoming[0] ?? files[files.length - 1];
  if (!pick) return null;
  const day = readJson<{ date: string; bankers: BankerTip[] }>(path.join(dir, pick));
  return day && { ...day, bankers: day.bankers.filter(coreBet) };
}

/** Settled results for the banker list only. Mixing in the match page bets
 *  would report a strike rate this list never had. */
export function bankerRecord(): RecordBucket | null {
  const rec = readJson<{ by_role?: Record<string, RecordBucket> }>(
    path.join(ENGINE, "record.json"),
  );
  return rec?.by_role?.banker ?? null;
}

export function settledBankers(limit = 20): BankerTip[] {
  const dir = path.join(ENGINE, "tips");
  if (!fs.existsSync(dir)) return [];
  const out: BankerTip[] = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const doc = readJson<{ tips: (BankerTip & { role?: string })[] }>(path.join(dir, f));
    for (const t of doc?.tips ?? []) {
      if (t.role === "banker" && t.status !== "pending") out.push(t);
    }
  }
  out.sort((a, b) => (a.kickoff < b.kickoff ? 1 : -1));
  return out.slice(0, limit);
}

export function kickoffLabel(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit", timeZone: "Europe/London",
  });
}

export type BuilderLeg = { market: string; selection: string; line: number | null };

export type BuilderTip = BankerTip & {
  selection: BuilderLeg[];
  naive_prob: number;
  correlation_effect: number;
  price_source: string;
};

/** Bet builders for the next day that has them. */
export function latestBuilders(): { date: string; builders: BuilderTip[] } | null {
  const dir = path.join(ENGINE, "betbuilder");
  if (!fs.existsSync(dir)) return null;
  const today = new Date().toISOString().slice(0, 10);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const pick = files.filter((f) => f.slice(0, 10) >= today)[0] ?? files[files.length - 1];
  if (!pick) return null;
  return readJson(path.join(dir, pick));
}

export function builderRecord(): RecordBucket | null {
  const rec = readJson<{ by_role?: Record<string, RecordBucket> }>(
    path.join(ENGINE, "record.json"),
  );
  return rec?.by_role?.builder ?? null;
}

export function settledBuilders(limit = 20): BuilderTip[] {
  const dir = path.join(ENGINE, "tips");
  if (!fs.existsSync(dir)) return [];
  const out: BuilderTip[] = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const doc = readJson<{ tips: (BuilderTip & { role?: string })[] }>(path.join(dir, f));
    for (const t of doc?.tips ?? []) {
      if (t.role === "builder" && t.status !== "pending") out.push(t);
    }
  }
  out.sort((a, b) => (a.kickoff < b.kickoff ? 1 : -1));
  return out.slice(0, limit);
}

// ---------------------------------------------------------------- stat packs

export type StatRow = {
  label: string;
  home: string | null;
  away: string | null;
  home_raw: number | number[] | null;
  away_raw: number | number[] | null;
};

export type StatTiming = {
  buckets: string[];
  scored: number[];
  conceded: number[];
  matches: number | null;
};

export type StatPack = {
  home: string;
  away: string;
  home_matches: number | null;
  away_matches: number | null;
  sections: { title: string; rows: StatRow[] }[];
  timing: { home: StatTiming | null; away: StatTiming | null };
  note: string;
  source?: { home: string | null; away: string | null };
  thin_sample?: string[];
};

export type EngineTip = BankerTip & {
  book_price?: number;
  role?: string;
  stat_line?: string | null;
  selection: string | BuilderLeg[];
  leg_detail?: { label: string; prob: number; adds: number }[];
  naive_prob?: number;
  correlation_effect?: number;
  price_source?: string;
};

export type BriefItem = {
  text: string;
  bar?: { type: "split"; home: number; away: number; unit: string }
    | { type: "target"; side: "home" | "away"; actual: number; expected: number }
    | { type: "record"; side: "home" | "away"; wins: number; draws: number; losses: number };
};

export type MarketRow = { group: string; selection: string; prob: number; price?: number; book_price?: number };

export type HeadToHead = {
  total: number;
  home_wins: number;
  away_wins: number;
  draws: number;
  meetings: { date: number; home: string; away: string; home_goals: number; away_goals: number }[];
  over25?: number;
  btts?: number;
};

export type Fixture = {
  h2h?: HeadToHead | null;
  international?: boolean;
  category_ids?: number[];
  country?: string;
  stats_brief?: BriefItem[];
  intro_stat?: string;
  card_stat?: string | null;
  player_props?: { condition: string; rows: (MarketRow & {
    side: "home" | "away"; minutes: number; appearances: number; events: number;
  })[] } | null;
  pricing?: { label: string; explanation: string };
  match_id: number;
  competition: string;
  tier?: number;
  home: string;
  away: string;
  kickoff: string;
  kickoff_unix: number;
  expected_goals?: { home: number; away: number };
  top_scores: { score: string; p: number; price?: number }[];
  profile: { label: string; value: string | null; detail: string }[];
  stat_pack: StatPack | null;
  builder?: GridBuilder | null;
  probabilities: MarketRow[];
  hub_picks?: { market: string; selection: string; p: number }[];
  rationale: string | null;
  tips: EngineTip[];
};

function engineDir(name: string): string[] {
  const dir = path.join(ENGINE, name);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
}

/** Every fixture the engine has priced, newest day last. */
export function allFixtures(): Fixture[] {
  const out: Fixture[] = [];
  for (const f of engineDir("fixtures")) {
    const doc = readJson<{ fixtures: Fixture[] }>(path.join(ENGINE, "fixtures", f));
    out.push(...(doc?.fixtures ?? []));
  }
  return out;
}

// A permanent incoming 301 must always have a live target, even after
// WordPress retention removes the original post.
let archived: Fixture[] | undefined;
export function statPackFixtures(): Fixture[] {
  if (archived && !import.meta.env.DEV) return archived;
  const seen = new Set<number>();
  // Keep archived fixtures intact. Extra legs use their original score grid.
  type Supplement = Pick<Fixture, "stats_brief" | "card_stat" | "h2h"> & { extra_legs?: GridLeg[] };
  const copy = readJson<Record<string, Supplement>>(
    path.join(ENGINE, "archived-match-copy.json"),
  );
  const preview = import.meta.env.DEV && process.env.OT_PREVIEW_FIXTURE
    ? readJson<Fixture>(process.env.OT_PREVIEW_FIXTURE)
    : null;
  const fixtures = allFixtures();
  if (preview) fixtures.unshift(preview);
  archived = fixtures.filter((f) => {
    if (!f.stat_pack) return false;
    if (seen.has(f.match_id)) return false;   // a fixture re-priced on two days
    seen.add(f.match_id);
    return true;
  }).map(f => {
    const { extra_legs, ...text } = copy?.[f.match_id] ?? {};
    const stale = f.tips.some(t => t.role === "main" && !coreBet(t));
    f = { ...f, tips: f.tips.filter(t => !["main", "banker"].includes(t.role ?? "") || coreBet(t)) };
    if (stale) {
      f.rationale = null;
      f.intro_stat = undefined;
      text.card_stat = null;
    }
    if (!extra_legs || !f.builder) return { ...f, ...text };
    const ids = new Set(f.builder.legs.map(l => l.id));
    const legs = [...f.builder.legs, ...extra_legs.filter(l => !ids.has(l.id))];
    return { ...f, ...text, builder: { ...f.builder, legs } };
  });
  paths = assignPaths(archived);
  return archived;
}

let paths = new Map<number,string>();
export function matchSlug(fx: Pick<Fixture,"match_id">): string {
  if (!paths.has(fx.match_id)) statPackFixtures();
  const path = paths.get(fx.match_id);
  if (!path) throw Error("Missing published fixture " + fx.match_id);
  return path.slice(1,-1);
}

// ------------------------------------------------------------- the record

/** One tickable leg of the in-page bet builder. */
export type GridLeg = {
  id: string;
  group: string;
  /** Reads under its own group heading in the list of legs. */
  label: string;
  /** Has to stand alone in the bet slip, where "Yes" means nothing. */
  slip: string;
  /** A score region or a separately priced corner selection. */
  spec: Record<string, string | number>;
  /** This leg on its own. Matches the published probability table wherever
   *  the leg is a row in it, so one ticked leg never contradicts the table. */
  p: number;
};

/** The joint score grid and everything needed to price any combination of
 *  legs inside the page, with no request back to us. */
export type GridBuilder = {
  /** Grid cells are integers; divide by this. */
  scale: number;
  /** Side length of the square grid, so cell (x, y) sits at x * size + y. */
  size: number;
  grid: number[];
  legs: GridLeg[];
  /** Worked combinations rendered as text, so the section says something
   *  without JavaScript and has a price in it for anything reading the page. */
  examples?: {
    legs: string[];
    p: number;
    fair: number;
    naive_fair: number;
    diff_pct: number;
  }[];
  /** The same bias correction applied everywhere else on the page. */
  adjust?: { a: number; b: number };
};

export type BacktestBucket = {
  bets: number; won: number; lost: number;
  strike_rate: number | null; average_odds: number | null;
  staked: number; profit: number; roi: number | null;
};

export type Backtest = {
  generated_at: string;
  season_id: string | number;
  stake: number;
  overall: BacktestBucket;
  by_month: Record<string, BacktestBucket>;
  by_market: Record<string, BacktestBucket>;
  calibration: {
    rows: { band: string; n: number; predicted: number; actual: number; gap: number }[];
    predictions: number;
    mean_predicted: number | null;
    mean_actual: number | null;
    rms_error: number | null;
    /** Whether the published probabilities have had the measured bias
     *  corrected out of them. Older backtest files predate the correction
     *  and carry neither this nor the uncorrected rows. */
    corrected?: boolean;
    uncorrected_rows?: { band: string; n: number; predicted: number; actual: number; gap: number }[];
    uncorrected_rms_error?: number | null;
  };
};

export function backtest(): Backtest | null {
  return readJson<Backtest>(path.join(ENGINE, "backtest.json"));
}

export type LiveRecord = {
  generated_at: string;
  overall: RecordBucket;
  by_market: Record<string, RecordBucket>;
  by_role: Record<string, RecordBucket>;
  by_competition: Record<string, RecordBucket>;
};

export function liveRecord(): LiveRecord | null {
  return readJson<LiveRecord>(path.join(ENGINE, "record.json"));
}

/** The day the public ledger opened: the earliest tip file we hold.
 *  Printed on the record page so nobody has to take the start date on trust. */
export function ledgerStart(): string | null {
  const files = engineDir("tips");
  return files.length ? files[0].slice(0, 10) : null;
}

/** Every settled tip, newest first. The ledger in full, not a selection. */
export function settledTips(limit?: number): EngineTip[] {
  const out: EngineTip[] = [];
  for (const f of engineDir("tips")) {
    const doc = readJson<{ tips: EngineTip[] }>(path.join(ENGINE, "tips", f));
    for (const t of doc?.tips ?? []) if (t.status !== "pending") out.push(t);
  }
  out.sort((a, b) => (a.kickoff < b.kickoff ? 1 : -1));
  return limit ? out.slice(0, limit) : out;
}
