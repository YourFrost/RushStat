import { MAP_POOL, MapName, Match, seriesWinner } from "./types";

export interface MatchView {
  match: Match;
  opponent: string;
  won: boolean;
  mapsFor: number;
  mapsAgainst: number;
}

export function teamMatches(matches: Match[], id: string): MatchView[] {
  return matches
    .filter((m) => m.status === "finished" && (m.teamA === id || m.teamB === id))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((m) => {
      const isA = m.teamA === id;
      const w = seriesWinner(m)!;
      const f = m.maps!.filter((r) => (r.scoreA > r.scoreB) === isA).length;
      return {
        match: m,
        opponent: isA ? m.teamB : m.teamA,
        won: (w === "A") === isA,
        mapsFor: f,
        mapsAgainst: m.maps!.length - f,
      };
    });
}

export function mapRecord(matches: Match[], id: string) {
  const rec = Object.fromEntries(MAP_POOL.map((m) => [m, { w: 0, l: 0 }])) as Record<MapName, { w: number; l: number }>;
  for (const m of matches) {
    if (m.status !== "finished" || (m.teamA !== id && m.teamB !== id)) continue;
    const isA = m.teamA === id;
    for (const r of m.maps!) {
      if ((r.scoreA > r.scoreB) === isA) rec[r.map].w++;
      else rec[r.map].l++;
    }
  }
  return MAP_POOL.map((map) => ({ map, ...rec[map], n: rec[map].w + rec[map].l }));
}

export function roundDiff(matches: Match[], id: string) {
  let f = 0;
  let a = 0;
  let n = 0;
  for (const m of matches) {
    if (m.status !== "finished" || (m.teamA !== id && m.teamB !== id)) continue;
    const isA = m.teamA === id;
    for (const r of m.maps!) {
      f += isA ? r.scoreA : r.scoreB;
      a += isA ? r.scoreB : r.scoreA;
      n++;
    }
  }
  return { perMap: n ? (f - a) / n : 0, n };
}

export function headToHead(matches: Match[], a: string, b: string) {
  const ms = matches.filter(
    (m) => m.status === "finished" && ((m.teamA === a && m.teamB === b) || (m.teamA === b && m.teamB === a)),
  );
  const wins = ms.filter((m) => (seriesWinner(m) === "A") === (m.teamA === a)).length;
  return { n: ms.length, winsA: wins, winsB: ms.length - wins, matches: ms.sort((x, y) => y.date.localeCompare(x.date)) };
}

export const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)} %`;

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";
