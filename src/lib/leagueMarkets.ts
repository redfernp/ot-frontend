import { coreBet } from "./coreBets.ts";
import type { Fixture, MarketRow } from "./engineTips";

export const markets = [
  ["1x2", "Match result"], ["best", "Our best bet"], ["btts", "Both teams to score"],
  ["over15", "Over 1.5 goals"], ["over25", "Over 2.5 goals"],
] as const;

type Choice = { label:string; chance?:number; odds?:string; ours?:boolean };
function choice(label:string, p:number, quote?:number):Choice {
  const book = quote && quote > 1 ? quote : undefined;
  return {label, chance:Math.round(p*100), odds:(book ?? 1/p).toFixed(2), ours:!book};
}

export function leagueChoices(fx:Fixture | undefined, tip?:string | null, odds?:string | null) {
  function strongest(group:string, line?:string) {
    const rows = fx?.probabilities.filter(r => r.group === group && r.prob > 0
      && (!line || r.selection.includes(line))) ?? [];
    const row:MarketRow | undefined = rows.sort((a,b) => b.prob-a.prob)[0];
    return row && choice(row.selection,row.prob,row.book_price);
  }
  const main = fx?.tips.find(t => t.role === "main" && coreBet(t));
  const picks:Record<string,Choice | undefined | null> = {
    "1x2":fx ? strongest("Match result") : tip ? {label:tip, odds:odds || undefined} : undefined,
    best:main && choice(main.evidence,main.model_prob,main.book_price),
    btts:strongest("Both teams to score"),
    over15:strongest("Total goals","1.5"),
    over25:strongest("Total goals","2.5"),
  };
  return markets.map(([id]) => ({id,pick:picks[id]}));
}
