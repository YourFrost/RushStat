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
  /** Per-map results, only when the provider exposes them (demo does, PandaScore free tier does not). */
  maps?: MapResult[];
  /** Series score in maps won; used when `maps` is unavailable. */
  score?: { a: number; b: number };
  /** Provider's own tournament tier (PandaScore: s/a/b/c/d), for filtering. */
  tier?: string;
}

/** Anything that can feed RushStat with teams & matches (demo, PandaScore, FACEIT, CSV...). */
export interface DataProvider {
  readonly label: string;
  readonly isDemo: boolean;
  /** true when matches carry map names + round scores (enables map model/veto/map stats). */
  readonly hasMapData: boolean;
  /** "Now" as seen by the provider; the demo uses a frozen date for determinism. */
  now(): Date;
  getTeams(): Promise<Team[]>;
  getMatches(): Promise<Match[]>;
}

/** Series score (maps won by A / B), from `score` or derived from `maps`. */
export function seriesScore(m: Match): { a: number; b: number } | null {
  if (m.status !== "finished") return null;
  if (m.score) return m.score;
  if (!m.maps) return null;
  const a = m.maps.filter((x) => x.scoreA > x.scoreB).length;
  return { a, b: m.maps.length - a };
}

export function seriesWinner(m: Match): "A" | "B" | null {
  const s = seriesScore(m);
  if (!s || s.a === s.b) return null;
  return s.a > s.b ? "A" : "B";
}
