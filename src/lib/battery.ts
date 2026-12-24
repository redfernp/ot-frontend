// The battery: how strong a bet is for its type. We take our chance of the bet
// winning and count how many of the games we have priced had a lower chance on
// their best bet of the same type. Five bars is the top 20%, four the next 20%
// and so on. The chance comes from the match page's own numbers.
import type { Fixture } from "./engineTips";

type Game = Pick<Fixture, "home" | "away" | "kickoff" | "probabilities" | "top_scores" | "builder" | "player_props">
  & { tips?: { role?: string; model_prob: number }[] };
/** `strength` is the percentage of games this bet beats, 1 to 99. */
export type Rating = { chance: number; strength: number };
type Reader = { chance: (game: Game) => number | null; best: (game: Game) => number | null };

const highest = (values: number[]) => (values.length ? Math.max(...values) : null);
const same = (read: Reader["chance"]): Reader => ({ chance: read, best: read });
const rows = (game: Game, group: string, ending = "") =>
  game.probabilities.filter(p => p.group === group && p.selection.toLowerCase().endsWith(ending.toLowerCase()));
const row = (game: Game, group: string, selection: string) =>
  game.probabilities.find(p => p.group === group && p.selection.toLowerCase() === selection.toLowerCase())?.prob ?? null;
const scorers = (game: Game) => (game.player_props?.rows ?? []).filter(r => r.group === "Anytime goalscorer");

/** Works out which numbers a bet uses. `market` is only needed for player names. */
function reader(bet: string, fixture: string, market?: string): Reader | null {
  const text = bet.trim().replace(/^correct score\s+/i, "");
  if (market === "Anytime goalscorer") {
    return {
      chance: game => scorers(game).find(r => r.selection === text)?.prob ?? null,
      best: game => highest(scorers(game).map(r => r.prob)),
    };
  }
  if (/^(over|under) \d+\.5 corners$/i.test(text)) {
    return { chance: game => row(game, "Corners", text), best: game => highest(rows(game, "Corners").map(r => r.prob)) };
  }
  if (/^both teams to score$/i.test(text)) return same(game => row(game, "Both teams to score", "Yes"));
  if (/^both teams to score: no$/i.test(text)) return same(game => row(game, "Both teams to score", "No"));
  if (/^(over|under) \d+\.5 goals$/i.test(text)) return same(game => row(game, "Total goals", text));
  if (/^draw$/i.test(text)) return same(game => row(game, "Match result", "Draw"));
  const score = text.match(/^(\d+)-(\d+)$/);
  if (score) {
    const [home, away] = [Number(score[1]), Number(score[2])];
    return {
      chance: game => {
        const listed = game.top_scores.find(s => s.score === `${home}-${away}`)?.p;
        if (listed !== undefined) return listed;
        const b = game.builder;
        return b && home < b.size && away < b.size ? b.grid[home * b.size + away] / b.scale : null;
      },
      best: game => highest(game.top_scores.map(s => s.p)),
    };
  }
  if (/^either team to win$/i.test(text)) {
    return { chance: game => row(game, "Double chance", text), best: game => highest(rows(game, "Double chance").map(r => r.prob)) };
  }
  // Bets on one team. The tip may use the bookmaker's name for the team, so
  // take the side from the tip's own fixture.
  const team = text.match(/^(.+?) (to win to nil|to win|or draw|to score \d\+)$/i);
  if (!team) return null;
  const side = fixture.split(/\s+v\s+/).map(t => t.trim().toLowerCase()).indexOf(team[1].trim().toLowerCase());
  if (side < 0) return null;
  const ending = team[2].toLowerCase();
  const group = ending === "to win" ? "Match result" : ending === "to win to nil" ? "Win to nil"
    : ending === "or draw" ? "Double chance" : "Team goals";
  return {
    chance: game => row(game, group, `${side ? game.away : game.home} ${ending}`),
    // Any double chance counts as the same bet type; the rest compare like with like.
    best: game => highest(rows(game, group, group === "Double chance" ? "" : ` ${ending}`).map(r => r.prob)),
  };
}

const builder: Reader = same(game => game.tips?.find(t => t.role === "builder")?.model_prob ?? null);

// Compare with games up to the bet's own day, so a rating never moves
// afterwards. The first days borrow the earliest games until there are enough.
const MIN_GAMES = 200;
const sorted = new WeakMap<object, Game[]>();

function rate(read: Reader | null, game: Game, games: Game[]): Rating | null {
  const chance = read?.chance(game) ?? null;
  if (!read || chance === null) return null;
  if (!sorted.has(games)) sorted.set(games, [...games].sort((a, b) => a.kickoff.localeCompare(b.kickoff)));
  const inOrder = sorted.get(games)!;
  const day = game.kickoff.slice(0, 10);
  const upTo = inOrder.filter(g => g.kickoff.slice(0, 10) <= day);
  const values = (upTo.length < MIN_GAMES ? inOrder.slice(0, MIN_GAMES) : upTo)
    .map(read.best).filter((v): v is number => v !== null);
  if (!values.length) return null;
  const beaten = values.filter(v => v < chance).length + values.filter(v => v === chance).length / 2;
  return { chance, strength: Math.min(99, Math.max(1, Math.round(100 * beaten / values.length))) };
}

export const rateBet = (bet: string, fixture: string, game: Game, games: Game[], market?: string) =>
  rate(reader(bet, fixture, market), game, games);
export const rateBuilder = (game: Game, games: Game[]) => rate(builder, game, games);

/** An acca wins only if every leg does. Its battery is the average of its legs. */
export function rateAcca(legs: (Rating | null)[]): Rating | null {
  const rated = legs.filter((l): l is Rating => l !== null);
  if (!legs.length || rated.length !== legs.length) return null;
  return {
    chance: rated.reduce((p, l) => p * l.chance, 1),
    strength: Math.round(rated.reduce((sum, l) => sum + l.strength, 0) / rated.length),
  };
}

export const bars = (strength: number) => Math.min(5, Math.max(1, Math.floor(strength / 20) + 1));
export const chanceText = (chance: number) => `${Math.round(chance * 100)}% chance`;
export const BATTERY_LINE = "The fuller the battery, the stronger the tip for its bet type.";
