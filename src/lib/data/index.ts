import { cache } from "react";
import { buildRatings } from "../model/elo";
import { backtest } from "../model/predict";
import { DataProvider } from "../types";
import { demoProvider } from "./demo";
import { pandascoreProvider } from "./pandascore";

// DATA_SOURCE=pandascore switches to real data; anything else = fictional demo data.
export const provider: DataProvider = process.env.DATA_SOURCE === "pandascore" ? pandascoreProvider : demoProvider;

/** Teams with fewer finished matches than this are hidden/not predicted (Elo too unreliable). */
export const MIN_MATCHES = 5;

export const getContext = cache(async () => {
  const [teams, matches] = await Promise.all([provider.getTeams(), provider.getMatches()]);
  const { ratings, history } = buildRatings(matches);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  return { teams, matches, ratings, history, teamById, hasMapData: provider.hasMapData, bt: backtest(matches, 40, MIN_MATCHES) };
});
