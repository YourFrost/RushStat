import Link from "next/link";
import { getContext } from "@/lib/data";
import { predict } from "@/lib/model/predict";
import { fmtDateTime } from "@/lib/stats";
import { ProbBar, SectionTitle } from "@/components/ui";
import { seriesWinner } from "@/lib/types";

export default async function Home() {
  const { matches, ratings, teamById } = await getContext();
  const upcoming = matches.filter((m) => m.status === "upcoming");
  const recent = matches.filter((m) => m.status === "finished").slice(-8).reverse();

  return (
    <>
      <h1 className="text-2xl font-bold">RushStat</h1>
      <p className="text-sm text-mute">Analyse et prédiction de matchs Counter-Strike</p>

      <SectionTitle>À venir</SectionTitle>
      <div className="space-y-3">
        {upcoming.map((m) => {
          const a = teamById.get(m.teamA)!;
          const b = teamById.get(m.teamB)!;
          const p = predict(ratings, m.teamA, m.teamB, m.bestOf);
          return (
            <Link key={m.id} href={`/matches/${m.id}`} className="card block p-4 active:bg-surface-2">
              <div className="mb-3 flex justify-between text-xs text-mute">
                <span>{m.event} · Bo{m.bestOf}</span>
                <span>{fmtDateTime(m.date)}</span>
              </div>
              <ProbBar a={a} b={b} pA={p.pA} />
            </Link>
          );
        })}
      </div>

      <SectionTitle>Derniers résultats</SectionTitle>
      <ul className="card divide-y divide-line">
        {recent.map((m) => {
          const a = teamById.get(m.teamA)!;
          const b = teamById.get(m.teamB)!;
          const w = seriesWinner(m);
          const sa = m.maps!.filter((r) => r.scoreA > r.scoreB).length;
          return (
            <li key={m.id}>
              <Link href={`/matches/${m.id}`} className="flex items-center justify-between px-4 py-3 text-sm num">
                <span className={w === "A" ? "font-semibold" : "text-mute"}>{a.tag}</span>
                <span className="text-mute">{sa} – {m.maps!.length - sa}</span>
                <span className={w === "B" ? "font-semibold" : "text-mute"}>{b.tag}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
