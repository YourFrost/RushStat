import { cacheLife } from "next/cache";
import { DataProvider, Match, Team } from "../types";
import { convert, PsMatch } from "./pandascore-convert";

/**
 * Reads PandaScore ONLY through the Supabase edge function `pandascore`, which keeps a
 * shared DB cache and a hard daily cap. Next's own cache sits on top (`use cache`), so most
 * page renders never even reach the edge function.
 *
 * Free-tier payloads carry the series score but NOT map names / round scores, hence
 * `hasMapData: false` (the map model is disabled on real data rather than faked).
 */
const HISTORY_DAYS = Number(process.env.PANDASCORE_HISTORY_DAYS ?? 120);

async function psGet(path: string, params: Record<string, string>): Promise<PsMatch[]> {
  "use cache";
  cacheLife("hours");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase env vars missing (needed to reach the pandascore function)");
  const target = `${url}/functions/v1/pandascore?${new URLSearchParams({ path, ...params })}`;
  // Retry with backoff on rate limiting / transient errors (a failed attempt is never cached).
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(target, { headers: { Authorization: `Bearer ${key}`, apikey: key } });
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    throw new Error(`pandascore function ${res.status} for ${path}`);
  }
}

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

async function pagedDay(path: string, extra: Record<string, string>): Promise<PsMatch[]> {
  const out: PsMatch[] = [];
  for (let page = 1; page <= 4; page++) {
    const rows = await psGet(path, { ...extra, "page[size]": "100", "page[number]": String(page) });
    out.push(...rows);
    if (rows.length < 100) break;
  }
  return out;
}

async function load(): Promise<{ teams: Team[]; matches: Match[] }> {
  "use cache";
  cacheLife("hours");
  const teams = new Map<string, Team>();
  const matches = new Map<string, Match>();
  const add = (c: ReturnType<typeof convert>) => {
    if (!c) return;
    matches.set(c.match.id, c.match);
    c.teams.forEach((t) => teams.set(t.id, t));
  };

  // Upcoming
  for (const m of await pagedDay("/csgo/matches/upcoming", { sort: "begin_at" })) {
    const c = convert(m, false);
    if (c && new Date(c.match.date).getTime() > Date.now() - 6 * 3600 * 1000) add(c);
  }

  // History, one UTC day at a time: elapsed days are immutable => cached 30 days upstream.
  const midnight = new Date();
  midnight.setUTCHours(0, 0, 0, 0);
  const days = Array.from({ length: HISTORY_DAYS + 1 }, (_, i) => new Date(midnight.getTime() - (i - 1) * 86400000));
  for (let i = 0; i < days.length; i += 2) {
    const batch = await Promise.all(
      days.slice(i, i + 2).map((end) => {
        const start = new Date(end.getTime() - 86400000);
        return pagedDay("/csgo/matches/past", { sort: "begin_at", "range[begin_at]": `${iso(start)},${iso(end)}` });
      }),
    );
    for (const rows of batch) for (const m of rows) add(convert(m, true));
  }
  return { teams: [...teams.values()], matches: [...matches.values()].sort((a, b) => a.date.localeCompare(b.date)) };
}

export const pandascoreProvider: DataProvider = {
  label: "Données PandaScore (via cache partagé)",
  isDemo: false,
  hasMapData: false,
  now: () => new Date(),
  async getTeams() {
    return (await load()).teams;
  },
  async getMatches() {
    return (await load()).matches;
  },
};
