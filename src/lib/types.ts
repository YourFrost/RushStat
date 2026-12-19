export const MAP_POOL = [
  "Mirage",
  "Inferno",
  "Nuke",
  "Ancient",
  "Anubis",
  "Dust2",
  "Overpass",
] as const;
export type MapName = (typeof MAP_POOL)[number];

export interface Team {
  id: string;
  name: string;
  tag: string;
  country: string;
}

export interface MapResult {
  map: MapName;
  scoreA: number;
  scoreB: number;
}

export interface Match {
  id: string;
  /** ISO date (UTC) */
  date: string;
  event: string;
  bestOf: 1 | 3 | 5;
  teamA: string;
  teamB: string;
  status: "finished" | "upcoming";
  /** Only for finished matches */
  maps?: MapResult[];
}

/** Anything that can feed RushStat with teams & matches (demo, PandaScore, FACEIT, CSV...). */
export interface DataProvider {
  readonly label: string;
  readonly isDemo: boolean;
  /** "Now" as seen by the provider; the demo uses a frozen date for determinism. */
  now(): Date;
  getTeams(): Promise<Team[]>;
  getMatches(): Promise<Match[]>;
}

export function seriesWinner(m: Match): "A" | "B" | null {
  if (m.status !== "finished" || !m.maps) return null;
  const a = m.maps.filter((x) => x.scoreA > x.scoreB).length;
  const b = m.maps.length - a;
  return a > b ? "A" : "B";
}
