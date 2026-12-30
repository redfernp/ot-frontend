// How a racing result reads on the page. Placed uses the each-way places for
// that race (a race too small for each-way counts the winner only).
const LETTERS: Record<string, string> = {
  F: "Fell", UR: "Unseated rider", PU: "Pulled up", BD: "Brought down", RO: "Ran out", RR: "Refused to race",
  REF: "Refused", R: "Refused", SU: "Slipped up", CO: "Carried out", LFT: "Left at the start", DSQ: "Disqualified", DQ: "Disqualified",
};
const ordinal = (n: number) =>
  `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;

export type Outcome = { kind: "won" | "placed" | "lost" | "void" | "pending"; label: string };

export function outcome(finish: string | null, places: number | null): Outcome {
  if (finish == null || finish === "") return { kind: "pending", label: "Result to come" };
  if (finish === "Void" || finish === "NR") return { kind: "void", label: "Non-runner or void" };
  const n = Number(finish);
  if (n === 1) return { kind: "won", label: "Won" };
  if (Number.isInteger(n) && n > 1) {
    return n <= (places ?? 0) ? { kind: "placed", label: `${ordinal(n)}, placed` } : { kind: "lost", label: ordinal(n) };
  }
  return { kind: "lost", label: LETTERS[finish.toUpperCase()] ?? finish };
}

/** Settled NAPs only: non-runners, void races and results to come are left out. */
export function napRecord(list: Array<{ finish: string | null; places: number | null }>) {
  const settled = list.map((n) => outcome(n.finish, n.places)).filter((o) => o.kind !== "void" && o.kind !== "pending");
  const won = settled.filter((o) => o.kind === "won").length;
  return { settled: settled.length, won, placed: won + settled.filter((o) => o.kind === "placed").length };
}
