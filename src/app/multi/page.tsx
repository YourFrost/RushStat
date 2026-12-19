import { SectionTitle } from "@/components/ui";

export default function Multi() {
  const steps = [
    "Comptes et connexion (Supabase Auth)",
    "Créer un groupe d'amis, invitation par lien",
    "Pronostics par tournoi / match, verrouillés au début du match",
    "Points : bon vainqueur, score exact, bonus si vous battez le modèle",
    "Classement du groupe et historique",
  ];
  return (
    <>
      <h1 className="text-2xl font-bold">Mode Multi</h1>
      <p className="mt-1 text-sm text-mute">Pronostics de tournois entre proches — pas encore développé.</p>
      <SectionTitle>Prévu</SectionTitle>
      <ol className="card list-decimal space-y-2 py-4 pl-8 pr-4 text-sm">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
    </>
  );
}
