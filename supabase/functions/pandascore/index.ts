// RushStat -> PandaScore caching proxy.
// Every read goes through here: fresh cache => 0 upstream calls; stale/failed => serve stale.
// A hard daily cap (DAILY_CAP, default 500) bounds upstream usage whatever the callers do.
// Secret required (Supabase dashboard > Edge Functions > Secrets): PANDASCORE_TOKEN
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

Deno.serve(async (req) => {
  if (req.method !== "GET") return json({ error: "method not allowed" }, 405);

  const url = new URL(req.url);
  const path = url.searchParams.get("path") ?? "";
  if (!PATH_OK.test(path)) return json({ error: "path not allowed" }, 400);

  // Forward only whitelisted params, sorted => stable cache key.
  const params: [string, string][] = [];
  for (const [k, v] of url.searchParams) {
    if (k === "path") continue;
    if (!PARAM_KEY_OK.test(k) || !PARAM_VAL_OK.test(v)) return json({ error: `param not allowed: ${k}` }, 400);
    params.push([k, v]);
  }
  params.sort(([a], [b]) => a.localeCompare(b));
  const qs = new URLSearchParams(params).toString();
  const key = qs ? `${path}?${qs}` : path;

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data: row } = await sb.from("api_cache").select("payload,fetched_at,ttl_seconds,status").eq("key", key).maybeSingle();
  const ageS = row ? (Date.now() - new Date(row.fetched_at).getTime()) / 1000 : Infinity;
  if (row && ageS < row.ttl_seconds) {
    return json(row.payload, 200, { "x-cache": "HIT", "x-cache-age": String(Math.round(ageS)) });
  }

  const stale = (reason: string) =>
    row ? json(row.payload, 200, { "x-cache": "STALE", "x-cache-reason": reason, "x-cache-age": String(Math.round(ageS)) }) : null;

  const token = Deno.env.get("PANDASCORE_TOKEN");
  if (!token) return stale("no-token") ?? json({ error: "PANDASCORE_TOKEN not configured" }, 503);

  const { data: allowed, error: budgetErr } = await sb.rpc("reserve_upstream_call", { cap: DAILY_CAP });
  if (budgetErr) return stale("budget-error") ?? json({ error: "budget check failed" }, 500);
  if (!allowed) return stale("daily-cap") ?? json({ error: "daily upstream cap reached" }, 429, { "x-cache": "MISS-CAPPED" });

  let up: Response;
  try {
    up = await fetch(`${UPSTREAM}${key}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  } catch {
    return stale("upstream-unreachable") ?? json({ error: "upstream unreachable" }, 502);
  }
  if (!up.ok) {
    await up.body?.cancel();
    return stale(`upstream-${up.status}`) ?? json({ error: "upstream error", status: up.status }, up.status === 429 ? 429 : 502);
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
  return json(payload, 200, { "x-cache": "MISS", ...(remaining ? { "x-upstream-remaining": remaining } : {}) });
});
