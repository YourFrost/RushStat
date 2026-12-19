import { DataProvider, MAP_POOL, MapName, MapResult, Match, Team } from "../types";

/**
 * FICTIONAL demo data. Team names are invented on purpose: nothing here
 * reflects real teams or real results. Swap this provider for a real one
 * (PandaScore, FACEIT, CSV import) by implementing `DataProvider`.
 */

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TEAM_DEFS: [string, string, string][] = [
  ["Nova Squad", "NVA", "FR"],
  ["Iron Wolves", "IRW", "DK"],
  ["Pixel Storm", "PXS", "SE"],
  ["Red Falcons", "RFL", "BR"],
  ["Ghost Protocol", "GHP", "US"],
  ["Cobalt Five", "CB5", "PL"],
  ["Zenith", "ZEN", "DE"],
  ["Black Mamba", "BMB", "BR"],
  ["Arctic Fox", "ARF", "FI"],
  ["Overclock", "OVC", "UA"],
  ["Static Noise", "STN", "GB"],
  ["Lunar Tide", "LNT", "KZ"],
  ["Titan Core", "TTC", "RU"],
  ["Echo Unit", "ECU", "CA"],
  ["Ember", "EMB", "ES"],
  ["Vortex Gaming", "VTX", "NL"],
];

const EVENTS = [
  "Rush Open",
  "Winter Clash",
  "Frag Masters",
  "Apex Series",
];

export const DEMO_NOW = new Date("2026-12-19T12:00:00Z");

function build() {
  const rnd = mulberry32(20261219);
  const teams: Team[] = TEAM_DEFS.map(([name, tag, country]) => ({
    id: tag.toLowerCase(),
    name,
    tag,
    country,
  }));

  // Hidden "true" strengths used only to generate plausible results.
  const strength = new Map<string, number>();
  const mapSkill = new Map<string, Record<MapName, number>>();
  teams.forEach((t, i) => {
    strength.set(t.id, 1650 - i * 14 + (rnd() - 0.5) * 60);
    const ms = {} as Record<MapName, number>;
    for (const m of MAP_POOL) ms[m] = (rnd() - 0.5) * 90;
    mapSkill.set(t.id, ms);
  });

  const pMap = (a: string, b: string, map: MapName) => {
    const d =
      strength.get(a)! + mapSkill.get(a)![map] - (strength.get(b)! + mapSkill.get(b)![map]);
    return 1 / (1 + Math.pow(10, -d / 400));
  };

  const playMap = (a: string, b: string, map: MapName): MapResult => {
    const aWins = rnd() < pMap(a, b, map);
    const l = rnd() < 0.15 ? 12 + Math.floor(rnd() * 3) : 2 + Math.floor(rnd() * 10); // loser rounds
    const w = l <= 11 ? 13 : l + 2;
    return aWins ? { map, scoreA: w, scoreB: l } : { map, scoreA: l, scoreB: w };
  };

  const pickMaps = (n: number): MapName[] => {
    const pool = [...MAP_POOL];
    const out: MapName[] = [];
    while (out.length < n) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return out;
  };

  const matches: Match[] = [];
  const start = new Date("2026-06-01T12:00:00Z").getTime();
  const day = 86400000;
  let id = 1;
  const totalDays = Math.round((DEMO_NOW.getTime() - start) / day);

  for (let d = 0; d <= totalDays + 4; d++) {
    const date = new Date(start + d * day);
    const upcoming = date.getTime() > DEMO_NOW.getTime();
    const pool = teams.map((t) => t.id).sort(() => rnd() - 0.5);
    const nMatches = upcoming ? (d - totalDays <= 3 ? 3 : 0) : 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < nMatches; k++) {
      const a = pool.pop()!;
      const b = pool.pop()!;
      const bestOf = (rnd() < 0.2 ? 1 : rnd() < 0.85 ? 3 : 5) as 1 | 3 | 5;
      const m: Match = {
        id: `m${id++}`,
        date: new Date(date.getTime() + (12 + k * 3) * 3600000 - 12 * 3600000 + 10 * 3600000).toISOString(),
        event: EVENTS[Math.floor((d / 14) % EVENTS.length)],
        bestOf,
        teamA: a,
        teamB: b,
        status: upcoming ? "upcoming" : "finished",
      };
      if (!upcoming) {
        const need = Math.ceil(bestOf / 2);
        const maps = pickMaps(bestOf);
        const res: MapResult[] = [];
        let wa = 0;
        let wb = 0;
        for (const map of maps) {
          if (wa === need || wb === need) break;
          const r = playMap(a, b, map);
          res.push(r);
          if (r.scoreA > r.scoreB) wa++;
          else wb++;
        }
        m.maps = res;
      }
      matches.push(m);
    }
  }
  matches.sort((x, y) => x.date.localeCompare(y.date));
  return { teams, matches };
}

let cache: { teams: Team[]; matches: Match[] } | null = null;

export const demoProvider: DataProvider = {
  label: "Données de démonstration (fictives)",
  isDemo: true,
  hasMapData: true,
  now: () => DEMO_NOW,
  async getTeams() {
    return (cache ??= build()).teams;
  },
  async getMatches() {
    return (cache ??= build()).matches;
  },
};
