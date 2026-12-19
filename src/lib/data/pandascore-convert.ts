import { Match, Team } from "../types";

export interface PsOpponent {
  opponent: { id: number; name: string; acronym: string | null; location: string | null };
}
export interface PsMatch {
  id: number;
  status: string;
  begin_at: string | null;
  scheduled_at: string | null;
  number_of_games: number | null;
  forfeit: boolean;
  winner_id: number | null;
  opponents: PsOpponent[];
  results: { score: number; team_id: number }[];
  league?: { name: string } | null;
  tournament?: { name: string; tier?: string | null } | null;
}

export function convert(m: PsMatch, finished: boolean): { match: Match; teams: Team[] } | null {
  if (m.opponents?.length !== 2) return null;
  const [oa, ob] = m.opponents.map((o) => o.opponent);
  const date = m.begin_at ?? m.scheduled_at;
  if (!date) return null;
  const n = m.number_of_games ?? 1;
  const mk = (t: PsOpponent["opponent"]): Team => ({
    id: String(t.id),
    name: t.name,
    tag: (t.acronym || t.name).slice(0, 5).toUpperCase(),
    country: t.location ?? "—",
  });
  const base: Match = {
    id: String(m.id),
    date,
    event: [m.league?.name, m.tournament?.name].filter(Boolean).join(" · ") || "—",
    bestOf: n >= 5 ? 5 : n >= 3 ? 3 : 1,
    teamA: String(oa.id),
    teamB: String(ob.id),
    status: finished ? "finished" : "upcoming",
    tier: m.tournament?.tier ?? undefined,
  };
  if (finished) {
    if (m.status !== "finished" || m.forfeit || m.winner_id == null) return null;
    const a = m.results.find((r) => r.team_id === oa.id)?.score;
    const b = m.results.find((r) => r.team_id === ob.id)?.score;
    if (a == null || b == null || a === b) return null;
    base.score = { a, b };
  }
  return { match: base, teams: [mk(oa), mk(ob)] };
}

