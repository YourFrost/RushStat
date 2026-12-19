// Fills the shared PandaScore cache SEQUENTIALLY (one request at a time, with a pause), so the
// first `next build` / first visit does not fire a burst of parallel upstream calls (-> 429).
// Cached days are free: the edge function answers HIT without calling PandaScore.
// Usage: node --env-file=.env.local scripts/warm-cache.mjs
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const DAYS = Number(process.env.PANDASCORE_HISTORY_DAYS ?? 120);
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL / _PUBLISHABLE_KEY missing");

const iso = (d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stats = { HIT: 0, MISS: 0, STALE: 0, fail: 0 };

async function get(path, params) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(`${url}/functions/v1/pandascore?${new URLSearchParams({ path, ...params })}`, {
      headers: { Authorization: `Bearer ${key}`, apikey: key },
    });
    if (res.ok) {
      const c = res.headers.get("x-cache") ?? "?";
      stats[c] = (stats[c] ?? 0) + 1;
      if (c === "MISS") await sleep(700); // be gentle only when we really hit PandaScore
      return res.json();
    }
    if (res.status === 429 || res.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
    break;
  }
  stats.fail++;
  return [];
}

async function paged(path, extra) {
  for (let page = 1; page <= 4; page++) {
    const rows = await get(path, { ...extra, "page[size]": "100", "page[number]": String(page) });
    if (rows.length < 100) break;
  }
}

await paged("/csgo/matches/upcoming", { sort: "begin_at" });
const midnight = new Date();
midnight.setUTCHours(0, 0, 0, 0);
for (let i = 0; i <= DAYS; i++) {
  const end = new Date(midnight.getTime() - (i - 1) * 86400000);
  const start = new Date(end.getTime() - 86400000);
  await paged("/csgo/matches/past", { sort: "begin_at", "range[begin_at]": `${iso(start)},${iso(end)}` });
}
console.log("done", stats);
