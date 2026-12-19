import { describe, expect, it } from "vitest";
import { demoProvider } from "../data/demo";
import { buildRatings } from "./elo";
import { backtest, predict, seriesProb, veto } from "./predict";
import { MAP_POOL } from "../types";

describe("seriesProb", () => {
  it("is 0.5 for coin flips and symmetric", () => {
    expect(seriesProb([0.5, 0.5, 0.5], 3)).toBeCloseTo(0.5);
    expect(seriesProb([0.7, 0.7, 0.7], 3) + seriesProb([0.3, 0.3, 0.3], 3)).toBeCloseTo(1);
  });
  it("amplifies an edge with longer series", () => {
    const p = 0.6;
    expect(seriesProb([p], 1)).toBeCloseTo(0.6);
    expect(seriesProb([p, p, p], 3)).toBeGreaterThan(0.6);
    expect(seriesProb(Array(5).fill(p), 5)).toBeGreaterThan(seriesProb([p, p, p], 3));
  });
});

describe("veto", () => {
  const d = Object.fromEntries(MAP_POOL.map((m, i) => [m, (i - 3) * 20])) as Record<(typeof MAP_POOL)[number], number>;
  it("returns the right number of distinct maps", () => {
    for (const bo of [1, 3, 5] as const) {
      const maps = veto(d, bo);
      expect(maps.length).toBe(bo === 5 ? 5 : bo);
      expect(new Set(maps).size).toBe(maps.length);
    }
  });
});

describe("score-only matches (no map data)", () => {
  it("still updates Elo from the series result", () => {
    const mk = (i: number, w: "A" | "B") => ({
      id: String(i), date: `2026-01-${String(i + 1).padStart(2, "0")}T12:00:00Z`, event: "t", bestOf: 3 as const,
      teamA: "x", teamB: "y", status: "finished" as const, score: w === "A" ? { a: 2, b: 0 } : { a: 0, b: 2 },
    });
    const { ratings } = buildRatings([mk(1, "A"), mk(2, "A"), mk(3, "B"), mk(4, "A")]);
    expect(ratings.get("x")!.elo).toBeGreaterThan(1500);
    expect(ratings.get("y")!.elo).toBeLessThan(1500);
    expect(ratings.get("x")!.matches).toBe(4);
  });
});

describe("demo data + model", () => {
  it("has plausible finished results", async () => {
    const ms = await demoProvider.getMatches();
    const fin = ms.filter((m) => m.status === "finished");
    expect(fin.length).toBeGreaterThan(200);
    for (const m of fin) {
      for (const r of m.maps ?? []) {
        expect(Math.max(r.scoreA, r.scoreB)).toBeGreaterThanOrEqual(13);
        expect(r.scoreA).not.toBe(r.scoreB);
      }
    }
    expect(ms.some((m) => m.status === "upcoming")).toBe(true);
  });
  it("beats a coin flip on walk-forward backtest (Brier < 0.25)", async () => {
    const ms = await demoProvider.getMatches();
    const bt = backtest(ms);
    expect(bt.n).toBeGreaterThan(100);
    expect(bt.brier).toBeLessThan(0.25);
    expect(bt.accuracy).toBeGreaterThan(0.55);
  });
  it("predicts the higher-rated team as favourite", async () => {
    const ms = await demoProvider.getMatches();
    const { ratings } = buildRatings(ms);
    const sorted = [...ratings.entries()].sort((a, b) => b[1].elo - a[1].elo);
    const p = predict(ratings, sorted[0][0], sorted.at(-1)![0], 3);
    expect(p.pA).toBeGreaterThan(0.6);
    expect(p.low).toBeLessThan(p.pA);
    expect(p.high).toBeGreaterThan(p.pA);
  });
});
