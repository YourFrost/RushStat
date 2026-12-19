import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext } from "@/lib/data";
import { fmtDate, mapRecord, pct, roundDiff, teamMatches } from "@/lib/stats";
import { FormStrip, MapBars, SectionTitle } from "@/components/ui";
import { LineChart } from "@/components/charts";

export async function generateStaticParams() {
  const { teams, ratings } = await getContext();
  return teams.filter((t) => (ratings.get(t.id)?.matches ?? 0) >= 5).map((t) => ({ id: t.id }));
}

export default async function TeamPage(props: PageProps<"/teams/[id]">) {
  const { id } = await props.params;
  const { teamById, matches, ratings, history, hasMapData } = await getContext();
  const t = teamById.get(id);
  if (!t) notFound();
  const ms = teamMatches(matches, id);
  const wins = ms.filter((x) => x.won).length;
  const rd = roundDiff(matches, id);
  const maps = mapRecord(matches, id).sort((a, b) => b.w / (b.n || 1) - a.w / (a.n || 1));
  const points = (history.get(id) ?? []).map((p) => ({ x: new Date(p.date).getTime(), y: p.elo }));

  const stats = [
    { k: "Elo", v: String(Math.round(ratings.get(id)!.elo)) },
    { k: "Victoires", v: pct(ms.length ? wins / ms.length : 0) },
    ...(hasMapData ? [{ k: "Écart rounds / carte", v: (rd.perMap > 0 ? "+" : "") + rd.perMap.toFixed(1) }] : [{ k: "Matchs", v: String(ms.length) }]),
  ];

  return (
    <>
      <p className="text-xs text-mute">{t.country}</p>
      <h1 className="text-2xl font-bold">{t.name}</h1>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.k} className="card p-3">
            <div className="text-xl font-semibold num">{s.v}</div>
            <div className="text-xs text-mute">{s.k}</div>
          </div>
        ))}
      </div>

      <SectionTitle>Évolution du Elo</SectionTitle>
      <div className="card p-3">
        <LineChart yLabel="Elo" series={[{ name: t.tag, color: "var(--series-a)", points }]} />
      </div>

      <SectionTitle>Forme</SectionTitle>
      <div className="card p-4">
        <FormStrip results={ms.slice(0, 8).map((x) => x.won).reverse()} />
        <p className="mt-2 text-xs text-mute">Du plus ancien au plus récent</p>
      </div>

      {hasMapData && (
        <>
          <SectionTitle>Taux de victoire par carte</SectionTitle>
          <div className="card p-4"><MapBars rows={maps} /></div>
        </>
      )}

      <SectionTitle>Derniers matchs</SectionTitle>
      <ul className="card divide-y divide-line">
        {ms.slice(0, 10).map((x) => {
          const o = teamById.get(x.opponent)!;
          return (
            <li key={x.match.id}>
              <Link href={`/matches/${x.match.id}`} className="flex items-center justify-between px-4 py-3 text-sm num">
                <span className="w-14 text-xs text-mute">{fmtDate(x.match.date)}</span>
                <span className="flex-1">vs {o.name}</span>
                <span className="mr-3 text-mute">{x.mapsFor}–{x.mapsAgainst}</span>
                <span className="font-semibold" style={{ color: x.won ? "var(--good)" : "var(--bad)" }}>{x.won ? "V" : "D"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
