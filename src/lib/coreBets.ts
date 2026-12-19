// Older saved previews may still have a specialist market in the main slot.
const core = new Set(["1x2", "double_chance", "goals", "btts"]);
export function coreBet(tip: { market: string }) {
  return core.has(tip.market);
}

// The paul365 acca export uses H/D/A result codes. Ignore unknown legs.
export function resultAcca(acca: { legs: { pick?: string }[] }) {
  return acca.legs.length > 0 && acca.legs.every(leg => ["H", "D", "A"].includes(leg.pick ?? ""));
}
