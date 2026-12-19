import { getContext } from "@/lib/data";
import { pct } from "@/lib/stats";
import { SectionTitle } from "@/components/ui";
import { CalibrationChart } from "@/components/charts";
import { provider } from "@/lib/data";

export default async function ModelPage() {
  const { bt } = await getContext();
  const kpis = [
    { k: "Réussite", v: pct(bt.accuracy, 1), note: "pile ou face = 50 %" },
    { k: "Brier", v: bt.brier.toFixed(3), note: "pile ou face = 0,250 (plus bas = mieux)" },
    { k: "Log-loss", v: bt.logLoss.toFixed(3), note: "pile ou face = 0,693" },
  ];
  return (
    <>
      <h1 className="text-2xl font-bold">Fiabilité du modèle</h1>
      <p className="mt-1 text-sm text-mute">
        Évaluation « walk-forward » : chaque match est prédit avec uniquement les données antérieures, sur {bt.n} matchs.
      </p>
      {provider.isDemo && (
        <p className="card mt-3 border-sb p-3 text-sm">
          Ces chiffres portent sur des données <strong>fictives</strong> générées avec un niveau de hasard arbitraire. Ils
          vérifient que le code fonctionne, pas que la prédiction vaut quelque chose sur du vrai CS.
        </p>
      )}
      <div className="mt-4 grid grid-cols-3 gap-2">
        {kpis.map((s) => (
          <div key={s.k} className="card p-3">
            <div className="text-xl font-semibold num">{s.v}</div>
            <div className="text-xs">{s.k}</div>
            <div className="mt-1 text-[11px] leading-tight text-mute">{s.note}</div>
          </div>
        ))}
      </div>

      <SectionTitle>Calibration</SectionTitle>
      <div className="card p-4">
        <CalibrationChart bins={bt.bins} />
        <p className="mt-2 text-xs text-mute">
          Sur la diagonale = le modèle dit vrai (quand il annonce 70 %, l&apos;équipe gagne ~70 % du temps). La taille des points = nombre de matchs.
        </p>
      </div>

      <SectionTitle>Comment ça marche</SectionTitle>
      <ul className="card list-disc space-y-1.5 py-4 pl-8 pr-4 text-sm text-mute">
        <li>Note Elo globale par équipe, mise à jour après chaque série.</li>
        <li>Décalage par carte, réduit quand l&apos;équipe a peu joué la carte.</li>
        <li>Veto simplifié (bans/picks selon les écarts par carte), puis probabilité de série Bo1/Bo3/Bo5.</li>
        <li>Fourchette selon le nombre de matchs joués. Non pris en compte : roster, forme individuelle, LAN/online, enjeu.</li>
      </ul>
    </>
  );
}
