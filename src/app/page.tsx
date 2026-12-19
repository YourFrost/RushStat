import Link from "next/link";
import { getContext, MIN_MATCHES } from "@/lib/data";
import { predict } from "@/lib/model/predict";
import { fmtDateTime } from "@/lib/stats";
import { ProbBar, SectionTitle } from "@/components/ui";
import { seriesScore, seriesWinner } from "@/lib/types";

export default async function Home() {
  const { matches, ratings, teamById } = await getContext();
  const reliable = (id: string) => (ratings.get(id)?.matches ?? 0) >= MIN_MATCHES;
  const allUpcoming = matches.filter((m) => m.status === "upcoming");
  const upcoming = allUpcoming.filter((m) => reliable(m.teamA) && reliable(m.teamB)).slice(0, 25);
  const hidden = allUpcoming.length - allUpcoming.filter((m) => reliable(m.teamA) && reliable(m.teamB)).length;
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

      {hidden > 0 && (
        <p className="mt-3 text-xs text-mute">
          {hidden} match{hidden > 1 ? "s" : ""} masqué{hidden > 1 ? "s" : ""} : équipe(s) avec moins de {MIN_MATCHES} matchs connus, prédiction non fiable.
        </p>
      )}

      <SectionTitle>Derniers résultats</SectionTitle>
      <ul className="card divide-y divide-line">
        {recent.map((m) => {
          const a = teamById.get(m.teamA)!;
          const b = teamById.get(m.teamB)!;
          const w = seriesWinner(m);
          const sc = seriesScore(m)!;
          return (
            <li key={m.id}>
              <Link href={`/matches/${m.id}`} className="flex items-center justify-between px-4 py-3 text-sm num">
                <span className={w === "A" ? "font-semibold" : "text-mute"}>{a.tag}</span>
                <span className="text-mute">{sc.a} – {sc.b}</span>
                <span className={w === "B" ? "font-semibold" : "text-mute"}>{b.tag}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
