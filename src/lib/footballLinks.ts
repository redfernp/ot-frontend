import plan from "../../scripts/football-categories.json";
import archive from "../../engine/data/football-pairs.json";
import { categoryRedirects } from "./footballRoutes.mjs";

const redirects = new Map<string,string>(Object.entries({ ...categoryRedirects(plan), ...archive }));
export function addPairs(pairs: Record<string,string>) {
  for (const [from,to] of Object.entries(pairs)) redirects.set(from,to);
}

export function footballDestination(url: string) {
  const path = url.split(/[?#]/,1)[0];
  const key = path.endsWith("/") ? path : path+"/";
  const dest = redirects.get(key);
  return dest ? dest+url.slice(path.length) : url;
}
