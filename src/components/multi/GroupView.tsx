"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DbMatch, DbPrediction, LeaderRow, supabase } from "@/lib/supabase";
import { pct, fmtDateTime } from "@/lib/stats";
import { SectionTitle } from "@/components/ui";
import { AuthForm } from "./AuthForm";
import { useSession } from "./useSession";

export interface MatchInfo {
  a: { name: string; tag: string };
  b: { name: string; tag: string };
  pA: number;
}

type Tab = "picks" | "board" | "group";

function scoreOptions(bestOf: number, pick: "A" | "B"): [number, number][] {
  if (bestOf === 1) return [];
  const need = Math.ceil(bestOf / 2);
  const out: [number, number][] = [];
  for (let loser = 0; loser < need; loser++) out.push(pick === "A" ? [need, loser] : [loser, need]);
  return out;
}

function countdown(iso: string, now: number) {
  const ms = new Date(iso).getTime() - now;
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h >= 24 ? `${Math.floor(h / 24)} j ${h % 24} h` : h > 0 ? `${h} h ${m} min` : `${m} min`;
}

export function GroupView({ groupId, info }: { groupId: string; info: Record<string, MatchInfo> }) {
  const session = useSession();
  const [tab, setTab] = useState<Tab>("picks");
  const [group, setGroup] = useState<{ name: string; invite_code: string } | null | undefined>(undefined);
  const [matches, setMatches] = useState<DbMatch[]>([]);
  const [preds, setPreds] = useState<DbPrediction[]>([]);
  const [board, setBoard] = useState<LeaderRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const uid = session?.user.id;

  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      const sb = supabase();
      const [g, m, p, b] = await Promise.all([
        sb.from("groups").select("name,invite_code").eq("id", groupId).maybeSingle(),
        sb.from("matches").select("*").order("starts_at"),
        sb.from("predictions").select("*").eq("group_id", groupId),
        sb.from("group_leaderboard").select("user_id,display_name,played,points").eq("group_id", groupId),
      ]);
      if (cancelled) return;
      setGroup(g.data ?? null);
      setMatches((m.data as DbMatch[]) ?? []);
      setPreds((p.data as DbPrediction[]) ?? []);
      setBoard(
        ((b.data as LeaderRow[]) ?? [])
          .map((r) => ({ ...r, played: Number(r.played), points: Number(r.points) }))
          .sort((x, y) => y.points - x.points || x.display_name.localeCompare(y.display_name)),
      );
      setNow(Date.now());
    })();
    return () => {
      cancelled = true;
    };
  }, [session, groupId, tick]);

  if (session === undefined) return <p className="text-sm text-mute">Chargement…</p>;
  if (!session)
    return (
      <>
        <h1 className="text-2xl font-bold">Mode Multi</h1>
        <AuthForm />
      </>
    );
  if (group === undefined) return <p className="text-sm text-mute">Chargement…</p>;
  if (group === null)
    return (
      <>
        <p className="card p-4 text-sm">Groupe introuvable, ou vous n&apos;en faites pas partie.</p>
        <Link href="/multi" className="mt-3 inline-block text-sm underline">← Mes groupes</Link>
      </>
    );

  const open = matches.filter((m) => new Date(m.starts_at).getTime() > now);
  const closed = matches.filter((m) => new Date(m.starts_at).getTime() <= now).reverse();
  const names = new Map(board.map((r) => [r.user_id, r.display_name]));
  const mine = (matchId: string) => preds.find((p) => p.match_id === matchId && p.user_id === uid);

  async function save(m: DbMatch, pick: "A" | "B", score: [number, number] | null) {
    setErr(null);
    // optimistic update: the server (RLS) stays the authority, reload() reconciles
    setPreds((prev) => {
      const rest = prev.filter((x) => !(x.match_id === m.id && x.user_id === uid));
      return [
        ...rest,
        { id: `tmp-${m.id}`, group_id: groupId, user_id: uid!, match_id: m.id, pick, score_a: score?.[0] ?? null, score_b: score?.[1] ?? null },
      ];
    });
    const { error } = await supabase()
      .from("predictions")
      .upsert(
        { group_id: groupId, user_id: uid, match_id: m.id, pick, score_a: score?.[0] ?? null, score_b: score?.[1] ?? null },
        { onConflict: "group_id,user_id,match_id" },
      );
    if (error) setErr(error.message.includes("row-level security") ? "Ce match a déjà commencé : pronostic verrouillé." : error.message);
    reload();
  }

  async function share() {
    const url = `${window.location.origin}/multi?join=${group!.invite_code}`;
    if (navigator.share) await navigator.share({ title: `Rejoins ${group!.name} sur RushStat`, url }).catch(() => {});
    else {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  const tabs: [Tab, string][] = [["picks", "Pronos"], ["board", "Classement"], ["group", "Groupe"]];

  return (
    <>
      <Link href="/multi" className="text-sm text-mute">← Mes groupes</Link>
      <h1 className="mt-1 text-2xl font-bold">{group.name}</h1>

      <div className="mt-3 flex rounded-lg bg-surface-2 p-1 text-sm" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`flex-1 rounded-md py-2 ${tab === k ? "bg-surface-1 font-medium" : "text-mute"}`}>
            {label}
          </button>
        ))}
      </div>

      {err && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--bad)" }}>{err}</p>}

      {tab === "picks" && (
        <>
          <SectionTitle>À pronostiquer</SectionTitle>
          {open.filter((m) => info[m.id]).length === 0 && (
            <p className="card p-4 text-sm text-mute">
              Aucun match à pronostiquer pour l&apos;instant.
              {open.length > 0 && " (Les matchs de la source de données actuelle ne sont pas encore synchronisés avec le mode Multi.)"}
            </p>
          )}
          <div className="space-y-3">
            {open.map((m) => {
              const mi = info[m.id];
              if (!mi) return null;
              const p = mine(m.id);
              const opts = p ? scoreOptions(m.best_of, p.pick) : [];
              return (
                <div key={m.id} className="card p-4">
                  <div className="mb-3 flex justify-between text-xs text-mute">
                    <span>{m.tournament} · Bo{m.best_of}</span>
                    <span>Verrouillage dans {countdown(m.starts_at, now)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(["A", "B"] as const).map((side) => {
                      const t = side === "A" ? mi.a : mi.b;
                      const sel = p?.pick === side;
                      const color = side === "A" ? "var(--series-a)" : "var(--series-b)";
                      return (
                        <button
                          key={side}
                          aria-pressed={sel}
                          onClick={() => save(m, side, null)}
                          className="rounded-lg border-2 px-2 py-3 text-sm font-medium"
                          style={{ borderColor: sel ? color : "var(--line)", background: sel ? "var(--surface-2)" : "transparent" }}
                        >
                          {sel && <span aria-hidden>✓ </span>}
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-center text-xs text-mute num">
                    Le modèle : {mi.a.tag} {pct(mi.pA)} – {pct(1 - mi.pA)} {mi.b.tag}
                  </p>
                  {opts.length > 0 && (
                    <div className="mt-3 flex items-center gap-2 text-sm">
                      <span className="text-mute">Score exact (+2) :</span>
                      {opts.map(([x, y]) => {
                        const sel = p?.score_a === x && p?.score_b === y;
                        return (
                          <button key={`${x}${y}`} aria-pressed={sel} onClick={() => save(m, p!.pick, sel ? null : [x, y])} className={`rounded-md border px-3 py-1.5 num ${sel ? "border-ink bg-surface-2" : "border-line text-mute"}`}>
                            {x}–{y}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {closed.length > 0 && (
            <>
              <SectionTitle>Verrouillés — pronos de tout le monde</SectionTitle>
              <div className="space-y-3">
                {closed.map((m) => {
                  const mi = info[m.id];
                  const rows = preds.filter((x) => x.match_id === m.id);
                  return (
                    <div key={m.id} className="card p-4 text-sm">
                      <div className="mb-2 flex justify-between">
                        <span className="font-medium">{mi ? `${mi.a.tag} vs ${mi.b.tag}` : m.id}</span>
                        <span className="text-xs text-mute">{m.status === "finished" ? `Terminé ${m.score_a}–${m.score_b}` : fmtDateTime(m.starts_at)}</span>
                      </div>
                      {rows.length === 0 ? (
                        <p className="text-mute">Aucun prono.</p>
                      ) : (
                        <ul className="space-y-1">
                          {rows.map((r) => (
                            <li key={r.id} className="flex justify-between num">
                              <span>{names.get(r.user_id) ?? "?"}</span>
                              <span className="text-mute">
                                {mi ? (r.pick === "A" ? mi.a.tag : mi.b.tag) : r.pick}
                                {r.score_a !== null && ` ${r.score_a}–${r.score_b}`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {tab === "board" && (
        <>
          <SectionTitle>Classement</SectionTitle>
          <ol className="card divide-y divide-line">
            {board.map((r, i) => (
              <li key={r.user_id} className="flex items-center justify-between px-4 py-3 num">
                <span>
                  <span className="mr-3 inline-block w-5 text-mute">{i + 1}</span>
                  {r.display_name}
                  {r.user_id === uid && <span className="ml-2 text-xs text-mute">(vous)</span>}
                </span>
                <span><span className="font-semibold">{r.points}</span> <span className="text-xs text-mute">pts · {r.played} matchs</span></span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-mute">3 points pour le bon vainqueur, +2 pour le score exact. Les points arrivent quand les matchs sont terminés.</p>
        </>
      )}

      {tab === "group" && (
        <>
          <SectionTitle>Inviter des amis</SectionTitle>
          <div className="card p-4">
            <p className="text-sm text-mute">Code d&apos;invitation</p>
            <p className="my-1 font-mono text-xl tracking-wider">{group.invite_code}</p>
            <button onClick={share} className="mt-2 w-full rounded-lg bg-sa py-3 font-semibold text-black">
              {copied ? "Lien copié ✓" : "Partager le lien"}
            </button>
          </div>
          <SectionTitle>Membres ({board.length})</SectionTitle>
          <ul className="card divide-y divide-line">
            {board.map((r) => (
              <li key={r.user_id} className="px-4 py-3 text-sm">{r.display_name}</li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
