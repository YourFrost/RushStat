// RushStat -> PandaScore caching proxy (+ match sync for the Multi mode).
// Every read goes through here: fresh cache => 0 upstream calls; stale/failed => serve stale.
// A hard daily cap (DAILY_CAP, default 500) bounds upstream usage whatever the callers do.
// Secret required (Supabase dashboard > Edge Functions > Secrets): PANDASCORE_TOKEN
//
//   GET ?path=/csgo/...&<whitelisted params>   cached read
//   GET ?action=sync                           upsert upcoming matches into public.matches and
//                                              settle finished ones (throttled to once / 10 min)
import { createClient } from "jsr:@supabase/supabase-js@2";

const UPSTREAM = "https://api.pandascore.co";
const DAILY_CAP = Number(Deno.env.get("DAILY_CAP") ?? "500");

const PATH_OK =
  /^\/csgo\/(matches(\/(upcoming|running|past|\d+))?|teams(\/\d+)?|tournaments(\/\d+)?|series(\/\d+)?)$/;
const PARAM_KEY_OK = /^(page\[(size|number)\]|sort|filter\[[a-z_.]+\]|range\[[a-z_.]+\]|search\[[a-z_]+\])$/;
const PARAM_VAL_OK = /^[\w,.:+\- ]{1,100}$/;

function ttlFor(path: string, params: [string, string][]): number {
  // A fully elapsed day window of past matches no longer changes: keep it 30 days.
  const range = params.find(([k]) => k === "range[begin_at]")?.[1];
  if (range && path.endsWith("/past")) {
    const end = Date.parse(range.split(",")[1] ?? "");
    if (!Number.isNaN(end) && Date.now() - end > 36 * 3600 * 1000) return 30 * 24 * 3600;
  }
  if (path.endsWith("/running")) return 60;
  if (path.endsWith("/upcoming")) return 15 * 60;
  if (path.endsWith("/past")) return 60 * 60;
  if (path.includes("/teams")) return 24 * 3600;
  if (/\/matches\/\d+$/.test(path)) return 10 * 60;
  return 60 * 60;
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...extra },
  });

// deno-lint-ignore no-explicit-any
type SB = any;
type Cached =
  | { ok: true; payload: unknown; headers: Record<string, string> }
  | { ok: false; status: number; error: string; headers?: Record<string, string> };

/** Cache-first read of an upstream path. `raw` params are validated, sorted => stable key. */
async function cachedGet(sb: SB, path: string, raw: [string, string][]): Promise<Cached> {
  if (!PATH_OK.test(path)) return { ok: false, status: 400, error: "path not allowed" };
  for (const [k, v] of raw) {
    if (!PARAM_KEY_OK.test(k) || !PARAM_VAL_OK.test(v)) return { ok: false, status: 400, error: `param not allowed: ${k}` };
  }
  const params = [...raw].sort(([a], [b]) => a.localeCompare(b));
  const qs = new URLSearchParams(params).toString();
  const key = qs ? `${path}?${qs}` : path;

  const { data: row } = await sb.from("api_cache").select("payload,fetched_at,ttl_seconds,status").eq("key", key).maybeSingle();
  const ageS = row ? (Date.now() - new Date(row.fetched_at).getTime()) / 1000 : Infinity;
  if (row && ageS < row.ttl_seconds) {
    return { ok: true, payload: row.payload, headers: { "x-cache": "HIT", "x-cache-age": String(Math.round(ageS)) } };
  }

  const stale = (reason: string): Cached | null =>
    row
      ? { ok: true, payload: row.payload, headers: { "x-cache": "STALE", "x-cache-reason": reason, "x-cache-age": String(Math.round(ageS)) } }
      : null;

  const token = Deno.env.get("PANDASCORE_TOKEN");
  if (!token) return stale("no-token") ?? { ok: false, status: 503, error: "PANDASCORE_TOKEN not configured" };

  const { data: allowed, error: budgetErr } = await sb.rpc("reserve_upstream_call", { cap: DAILY_CAP });
  if (budgetErr) return stale("budget-error") ?? { ok: false, status: 500, error: "budget check failed" };
  if (!allowed) return stale("daily-cap") ?? { ok: false, status: 429, error: "daily upstream cap reached", headers: { "x-cache": "MISS-CAPPED" } };

  let up: Response;
  try {
    up = await fetch(`${UPSTREAM}${key}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  } catch {
    return stale("upstream-unreachable") ?? { ok: false, status: 502, error: "upstream unreachable" };
  }
  if (!up.ok) {
    await up.body?.cancel();
    return stale(`upstream-${up.status}`) ?? { ok: false, status: up.status === 429 ? 429 : 502, error: `upstream error ${up.status}` };
  }

  const payload = await up.json();
  await sb.from("api_cache").upsert({
    key,
    payload,
    status: 200,
    fetched_at: new Date().toISOString(),
    ttl_seconds: ttlFor(path, params),
  });
  const remaining = up.headers.get("x-rate-limit-remaining");
  return { ok: true, payload, headers: { "x-cache": "MISS", ...(remaining ? { "x-upstream-remaining": remaining } : {}) } };
}

// ---------------------------------------------------------------- Multi-mode sync
interface PsMatch {
  id: number;
  status: string;
  begin_at: string | null;
  scheduled_at: string | null;
  number_of_games: number | null;
  forfeit: boolean;
  winner_id: number | null;
  opponents: { opponent: { id: number } }[];
  results: { score: number; team_id: number }[];
  league?: { name: string } | null;
  tournament?: { name: string } | null;
}

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");

async function sync(sb: SB): Promise<Record<string, unknown>> {
  const { data: last } = await sb.from("api_cache").select("fetched_at").eq("key", "__sync__").maybeSingle();
  if (last && Date.now() - Date.parse(last.fetched_at) < 10 * 60 * 1000) return { skipped: "throttled" };
  // claim the slot first so concurrent callers skip
  await sb.from("api_cache").upsert({ key: "__sync__", payload: {}, ttl_seconds: 600, fetched_at: new Date().toISOString() });

  const result = { upserted: 0, settled: 0, errors: [] as string[] };
  const now = Date.now();

  // 1) upcoming -> matches (same cache key as the app's provider => no extra upstream call)
  const up = await cachedGet(sb, "/csgo/matches/upcoming", [["sort", "begin_at"], ["page[size]", "100"], ["page[number]", "1"]]);
  if (up.ok) {
    const cands = (up.payload as PsMatch[]).filter(
      (m) => m.opponents?.length === 2 && (m.begin_at ?? m.scheduled_at) && Date.parse((m.begin_at ?? m.scheduled_at)!) > now - 6 * 3600 * 1000,
    );
    const ids = cands.map((m) => String(m.id));
    const { data: existing } = ids.length ? await sb.from("matches").select("id,status,starts_at").in("id", ids) : { data: [] };
    const frozen = new Set(
      (existing ?? [])
        // never touch finished matches, nor move a match that already started (would reopen locked picks)
        .filter((r: { status: string; starts_at: string }) => r.status === "finished" || Date.parse(r.starts_at) <= now)
        .map((r: { id: string }) => r.id),
    );
    const rows = cands
      .filter((m) => !frozen.has(String(m.id)))
      .map((m) => {
        const n = m.number_of_games ?? 1;
        return {
          id: String(m.id),
          tournament: [m.league?.name, m.tournament?.name].filter(Boolean).join(" · ") || "—",
          team_a: String(m.opponents[0].opponent.id),
          team_b: String(m.opponents[1].opponent.id),
          best_of: n >= 5 ? 5 : n >= 3 ? 3 : 1,
          starts_at: m.begin_at ?? m.scheduled_at,
          status: "upcoming",
        };
      });
    if (rows.length) {
      const { error } = await sb.from("matches").upsert(rows);
      if (error) result.errors.push(`upsert: ${error.message}`);
      else result.upserted = rows.length;
    }
  } else result.errors.push(`upcoming: ${up.error}`);

  // 2) settle: DB matches that started but are still 'upcoming' -> look in recent past windows
  const { data: pending } = await sb.from("matches").select("id").eq("status", "upcoming").lt("starts_at", new Date().toISOString());
  const wait = new Set<string>((pending ?? []).map((p: { id: string }) => p.id));
  if (wait.size) {
    const midnight = new Date();
    midnight.setUTCHours(0, 0, 0, 0);
    for (let i = 0; i <= 3 && wait.size; i++) {
      const end = new Date(midnight.getTime() - (i - 1) * 86400000); // same windows as the app => shared cache keys
      const start = new Date(end.getTime() - 86400000);
      for (let page = 1; page <= 4; page++) {
        const r = await cachedGet(sb, "/csgo/matches/past", [
          ["sort", "begin_at"],
          ["range[begin_at]", `${iso(start)},${iso(end)}`],
          ["page[size]", "100"],
          ["page[number]", String(page)],
        ]);
        if (!r.ok) {
          result.errors.push(`past: ${r.error}`);
          break;
        }
        const rows = r.payload as PsMatch[];
        for (const m of rows) {
          const id = String(m.id);
          if (!wait.has(id) || m.status !== "finished" || m.forfeit || m.winner_id == null || m.opponents?.length !== 2) continue;
          const a = m.results.find((x) => x.team_id === m.opponents[0].opponent.id)?.score;
          const b = m.results.find((x) => x.team_id === m.opponents[1].opponent.id)?.score;
          if (a == null || b == null || a === b) continue;
          const { error } = await sb.from("matches").update({ status: "finished", winner: a > b ? "A" : "B", score_a: a, score_b: b }).eq("id", id);
          if (error) result.errors.push(`settle ${id}: ${error.message}`);
          else {
            wait.delete(id);
            result.settled++;
          }
        }
        if (rows.length < 100) break;
      }
    }
  }
  return result;
}

Deno.serve(async (req) => {
  if (req.method !== "GET") return json({ error: "method not allowed" }, 405);

  const url = new URL(req.url);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  if (url.searchParams.get("action") === "sync") return json(await sync(sb));

  const path = url.searchParams.get("path") ?? "";
  const raw: [string, string][] = [];
  for (const [k, v] of url.searchParams) if (k !== "path") raw.push([k, v]);

  const r = await cachedGet(sb, path, raw);
  return r.ok ? json(r.payload, 200, r.headers) : json({ error: r.error }, r.status, r.headers ?? {});
});
