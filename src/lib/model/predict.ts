import { MAP_POOL, MapName, Match, seriesWinner } from "../types";
import { applyMatch, chronological, getRating, Ratings, shrunkOffset } from "./elo";

/**
 * Elo estimates are noisy, which inflates rating gaps; predictions are
 * compressed by SCALE (<1). Checked on 3417 real PandaScore matches (grid over SCALE 0.4-2 and
 * K 16-48): the Brier surface is flat around this setting (best alternative gains 0.0005), so it is kept.
 */
export const SCALE = 0.75;
const expected = (diff: number) => 1 / (1 + Math.pow(10, (-diff * SCALE) / 400));

/** P(A wins the map) given ratings. */
export function mapProb(ratings: Ratings, a: string, b: string, map: MapName, eloShift = 0): number {
  const A = getRating(ratings, a);
  const B = getRating(ratings, b);
  const d = A.elo + shrunkOffset(A, map) - (B.elo + shrunkOffset(B, map)) + eloShift;
  return expected(d);
}

/**
 * Simplified veto. `d[map]` = A's advantage on that map (Elo points).
 * Bo1: alternate bans until one map is left.
 * Bo3: ban, ban, pick(A), pick(B), ban, ban, decider.
 * Bo5: ban, ban, then 4 alternating picks, decider.
 * Returns the maps in the order they would be played.
 */
export function veto(d: Record<MapName, number>, bestOf: 1 | 3 | 5): MapName[] {
  const left = new Set<MapName>(MAP_POOL);
  const best = (sign: 1 | -1) => [...left].reduce((x, y) => (sign * d[y] > sign * d[x] ? y : x));
  // A wants high d, B wants low d.
  const banA = () => left.delete(best(-1)); // A removes the map worst for A
  const banB = () => left.delete(best(1));
  const pickA = () => {
    const m = best(1);
    left.delete(m);
    return m;
  };
  const pickB = () => {
    const m = best(-1);
    left.delete(m);
    return m;
  };
  if (bestOf === 1) {
    let turnA = true;
    while (left.size > 1) {
      if (turnA) banA();
      else banB();
      turnA = !turnA;
    }
    return [...left];
  }
  banA();
  banB();
  if (bestOf === 3) {
    const out = [pickA(), pickB()];
    banA();
    banB();
    return [...out, ...left];
  }
  const out = [pickA(), pickB(), pickA(), pickB()];
  return [...out, ...left];
}

/** P(A wins the series) from per-map probabilities, in play order (DP over scores). */
export function seriesProb(ps: number[], bestOf: number): number {
  const need = Math.ceil(bestOf / 2);
  const memo = new Map<string, number>();
  const go = (i: number, a: number, b: number): number => {
    if (a === need) return 1;
    if (b === need) return 0;
    const k = `${i},${a},${b}`;
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    const p = ps[i] ?? 0.5;
    const v = p * go(i + 1, a + 1, b) + (1 - p) * go(i + 1, a, b + 1);
    memo.set(k, v);
    return v;
  };
  return go(0, 0, 0);
}

export interface Prediction {
  /** P(team A wins the series) */
  pA: number;
  /** Rough range accounting for rating uncertainty (few matches => wider). */
  low: number;
  high: number;
  maps: { map: MapName; pA: number; pickedBy: "A" | "B" | "decider" }[];
  eloA: number;
  eloB: number;
  /** 0..1, how much data backs the estimate */
  confidence: number;
}

export function predict(ratings: Ratings, a: string, b: string, bestOf: 1 | 3 | 5): Prediction {
  const A = getRating(ratings, a);
  const B = getRating(ratings, b);
  const diffs = Object.fromEntries(
    MAP_POOL.map((m) => [m, A.elo + shrunkOffset(A, m) - (B.elo + shrunkOffset(B, m))]),
  ) as Record<MapName, number>;
  const order = veto(diffs, bestOf);
  const compute = (shift: number) =>
    seriesProb(
      order.map((m) => mapProb(ratings, a, b, m, shift)),
      bestOf,
    );
  const pA = compute(0);
  // Elo std-error shrinks with matches played; combined for both teams.
  const sigma = 350 / Math.sqrt(1 + Math.min(A.matches, B.matches));
  const low = compute(-sigma);
  const high = compute(sigma);
  const pickedBy = (i: number): "A" | "B" | "decider" => {
    if (bestOf === 1 || i === order.length - 1) return "decider";
    return i % 2 === 0 ? "A" : "B";
  };
  return {
    pA,
    low,
    high,
    maps: order.map((m, i) => ({ map: m, pA: mapProb(ratings, a, b, m), pickedBy: pickedBy(i) })),
    eloA: A.elo,
    eloB: B.elo,
    confidence: Math.min(1, Math.min(A.matches, B.matches) / 60),
  };
}

export interface BacktestRow {
  matchId: string;
  date: string;
  p: number;
  won: boolean;
}

export interface Backtest {
  rows: BacktestRow[];
  accuracy: number;
  brier: number;
  logLoss: number;
  bins: { lo: number; hi: number; n: number; predicted: number; observed: number }[];
  n: number;
}

/** Walk-forward: predict each match using only data strictly before it. */
export function backtest(matches: Match[], warmup = 40, minMatches = 0): Backtest {
  const ratings: Ratings = new Map();
  const rows: BacktestRow[] = [];
  let seen = 0;
  for (const m of chronological(matches)) {
    if (m.status !== "finished") continue;
    const w = seriesWinner(m);
    if (!w) continue;
    const known = Math.min(getRating(ratings, m.teamA).matches, getRating(ratings, m.teamB).matches) >= minMatches;
    if (seen >= warmup && known) {
      const p = predict(ratings, m.teamA, m.teamB, m.bestOf).pA;
      rows.push({ matchId: m.id, date: m.date, p, won: w === "A" });
    }
    applyMatch(ratings, m);
    seen++;
  }
  const n = rows.length || 1;
  const eps = 1e-9;
  const accuracy = rows.filter((r) => (r.p >= 0.5) === r.won).length / n;
  const brier = rows.reduce((s, r) => s + (r.p - (r.won ? 1 : 0)) ** 2, 0) / n;
  const logLoss =
    -rows.reduce((s, r) => s + Math.log(Math.max(eps, r.won ? r.p : 1 - r.p)), 0) / n;
  const edges = [0, 0.3, 0.4, 0.5, 0.6, 0.7, 1.0001];
  const bins = edges.slice(0, -1).map((lo, i) => {
    const hi = edges[i + 1];
    const r = rows.filter((x) => x.p >= lo && x.p < hi);
    return {
      lo,
      hi: Math.min(1, hi),
      n: r.length,
      predicted: r.length ? r.reduce((s, x) => s + x.p, 0) / r.length : 0,
      observed: r.length ? r.filter((x) => x.won).length / r.length : 0,
    };
  });
  return { rows, accuracy, brier, logLoss, bins, n: rows.length };
}
