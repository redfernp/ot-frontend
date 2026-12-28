// Older saved previews may still have a specialist market in the main slot.
const core = new Set(["1x2", "double_chance", "goals", "btts"]);
export function coreBet(tip: { market: string }) {
  return core.has(tip.market);
}
