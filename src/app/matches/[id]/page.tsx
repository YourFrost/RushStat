import { notFound } from "next/navigation";
import { getContext } from "@/lib/data";
import { predict } from "@/lib/model/predict";
import { headToHead, fmtDate, fmtDateTime, pct, teamMatches } from "@/lib/stats";
import { FormStrip, ProbBar, SectionTitle, TeamLink } from "@/components/ui";
import { seriesWinner } from "@/lib/types";

export async function generateStaticParams() {
  const { matches } = await getContext();
  // upcoming + most recent only; the rest renders on demand
  return matches.slice(-150).map((m) => ({ id: m.id }));
}

export default async function MatchPage(props: PageProps<"/matches/[id]">) {
  const { id } = await props.params;
  const { matches, ratings, teamById, hasMapData } = await getContext();
  const m = matches.find((x) => x.id === id);
  if (!m) notFound();
  const a = teamById.get(m.teamA)!;
  const b = teamById.get(m.teamB)!;
  const p = predict(ratings, m.teamA, m.teamB, m.bestOf);
  const h2h = headToHead(matches, m.teamA, m.teamB);
  const formOf = (t: string) => teamMatches(matches, t).slice(0, 5).map((x) => x.won).reverse();
  const w = seriesWinner(m);

  return (
    <>
      <p className="text-xs text-mute">{m.event} · Bo{m.bestOf} · {m.status === "upcoming" ? fmtDateTime(m.date) : fmtDate(m.date)}</p>
      <h1 className="mt-1 text-xl font-bold">
        <TeamLink team={a} /> <span className="text-mute">vs</span> <TeamLink team={b} />
      </h1>

      {m.status === "finished" && (
        <p className="mt-2 text-sm text-mute">
          Terminé : victoire de <span className="text-ink">{(w === "A" ? a : b).name}</span>. Les probabilités ci-dessous utilisent
          les notes <em>actuelles</em> (après ce match) ; voir la page Modèle pour l&apos;évaluation honnête sans fuite de données.
        </p>
      )}

      <div className="card mt-4 p-4">
        <ProbBar a={a} b={b} pA={p.pA} low={p.low} high={p.high} />
        <p className="mt-3 text-xs text-mute">
          Confiance dans les données : {pct(p.confidence)}. Un écart sous 55/45 reste proche du pile ou face.
        </p>
      </div>

      {hasMapData ? (
        <>
      <SectionTitle>Cartes probables (veto simplifié)</SectionTitle>
      <ul className="card divide-y divide-line">
        {p.maps.map((x) => (
          <li key={x.map} className="px-4 py-3">
            <div className="mb-1.5 flex justify-between text-sm">
              <span>{x.map}</span>
              <span className="text-mute">
                {x.pickedBy === "decider" ? "Decider" : `Choix ${x.pickedBy === "A" ? a.tag : b.tag}`}
              </span>
            </div>
            <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${a.tag} ${pct(x.pA)} sur ${x.map}`}>
              <div style={{ width: `${x.pA * 100}%`, background: "var(--series-a)" }} />
              <div style={{ width: `${(1 - x.pA) * 100}%`, background: "var(--series-b)" }} />
            </div>
            <div className="mt-1 flex justify-between text-xs text-mute num">
              <span>{a.tag} {pct(x.pA)}</span>
              <span>{pct(1 - x.pA)} {b.tag}</span>
            </div>
          </li>
        ))}
      </ul>

        </>
      ) : (
        <p className="mt-4 text-xs text-mute">
          Pas de détail par carte avec cette source de données : la prédiction repose sur le niveau global des équipes.
        </p>
      )}

      <SectionTitle>Forme (5 derniers)</SectionTitle>
      <div className="card space-y-3 p-4 text-sm">
        {[a, b].map((t) => (
          <div key={t.id} className="flex items-center justify-between">
            <span>{t.name}</span>
            <FormStrip results={formOf(t.id)} />
          </div>
        ))}
        <div className="flex justify-between border-t border-line pt-3 num text-mute">
          <span>Elo</span>
          <span><span className="text-ink">{Math.round(p.eloA)}</span> vs <span className="text-ink">{Math.round(p.eloB)}</span></span>
        </div>
      </div>

      <SectionTitle>Face-à-face</SectionTitle>
      <div className="card p-4 text-sm">
        {h2h.n === 0 ? (
          <p className="text-mute">Aucune rencontre dans les données.</p>
        ) : (
          <p className="num">
            {a.tag} <span className="font-semibold">{h2h.winsA}</span> – <span className="font-semibold">{h2h.winsB}</span> {b.tag}
            <span className="text-mute"> sur {h2h.n} match{h2h.n > 1 ? "s" : ""} (non utilisé par le modèle)</span>
          </p>
        )}
      </div>
    </>
  );
}
