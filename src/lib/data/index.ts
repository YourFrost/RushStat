import { cache } from "react";
import { buildRatings } from "../model/elo";
import { backtest } from "../model/predict";
import { DataProvider } from "../types";
import { demoProvider } from "./demo";

// Swap here for a real provider (PandaScore, FACEIT, CSV...) later.
export const provider: DataProvider = demoProvider;

export const getContext = cache(async () => {
  const [teams, matches] = await Promise.all([provider.getTeams(), provider.getMatches()]);
  const { ratings, history } = buildRatings(matches);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  return { teams, matches, ratings, history, teamById, now: provider.now(), bt: backtest(matches) };
});
