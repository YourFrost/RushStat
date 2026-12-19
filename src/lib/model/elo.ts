import { MAP_POOL, MapName, Match, seriesWinner } from "../types";

export const BASE = 1500;
const K_SERIES = 24;
const K_MAP_OFFSET = 14;

const expected = (diff: number) => 1 / (1 + Math.pow(10, -diff / 400));

export interface TeamRating {
  elo: number;
  /** Per-map rating offset vs. the team's global Elo. */
  offset: Record<MapName, number>;
  /** Maps played per map (to know how much to trust the offset). */
  mapsPlayed: Record<MapName, number>;
  matches: number;
}

export interface EloPoint {
  date: string;
  elo: number;
  matchId: string;
}

export type Ratings = Map<string, TeamRating>;

const zeroMaps = () => Object.fromEntries(MAP_POOL.map((m) => [m, 0])) as Record<MapName, number>;

export function newRating(): TeamRating {
  return { elo: BASE, offset: zeroMaps(), mapsPlayed: zeroMaps(), matches: 0 };
}

export function getRating(r: Ratings, id: string): TeamRating {
  let x = r.get(id);
  if (!x) {
    x = newRating();
    r.set(id, x);
  }
  return x;
}

/** Offset shrunk toward 0 when the team has few games on the map. */
export function shrunkOffset(r: TeamRating, map: MapName): number {
  const n = r.mapsPlayed[map];
  return (r.offset[map] * n) / (n + 4);
}

/** Apply one finished match to the ratings (mutates). */
export function applyMatch(ratings: Ratings, m: Match): void {
  const w = seriesWinner(m);
  if (!w || !m.maps) return;
  const A = getRating(ratings, m.teamA);
  const B = getRating(ratings, m.teamB);

  for (const r of m.maps) {
    const pa = expected(A.elo + A.offset[r.map] - (B.elo + B.offset[r.map]));
    const res = r.scoreA > r.scoreB ? 1 : 0;
    A.offset[r.map] += K_MAP_OFFSET * (res - pa);
    B.offset[r.map] -= K_MAP_OFFSET * (res - pa);
    A.mapsPlayed[r.map]++;
    B.mapsPlayed[r.map]++;
  }

  const pS = expected(A.elo - B.elo);
  const resS = w === "A" ? 1 : 0;
  A.elo += K_SERIES * (resS - pS);
  B.elo -= K_SERIES * (resS - pS);
  A.matches++;
  B.matches++;
}

export function chronological(matches: Match[]): Match[] {
  return [...matches].sort((a, b) => a.date.localeCompare(b.date));
}

export function buildRatings(matches: Match[]): { ratings: Ratings; history: Map<string, EloPoint[]> } {
  const ratings: Ratings = new Map();
  const history = new Map<string, EloPoint[]>();
  for (const m of chronological(matches)) {
    if (m.status !== "finished") continue;
    applyMatch(ratings, m);
    for (const id of [m.teamA, m.teamB]) {
      const arr = history.get(id) ?? [];
      arr.push({ date: m.date, elo: Math.round(getRating(ratings, id).elo), matchId: m.id });
      history.set(id, arr);
    }
  }
  return { ratings, history };
}
