import Link from "next/link";
import { getContext, MIN_MATCHES } from "@/lib/data";
import { teamMatches } from "@/lib/stats";

export default async function Teams() {
  const { teams, ratings, matches } = await getContext();
  const rows = teams
    .map((t) => ({ t, r: ratings.get(t.id), ms: teamMatches(matches, t.id) }))
    .filter((x): x is typeof x & { r: NonNullable<typeof x.r> } => !!x.r && x.r.matches >= MIN_MATCHES)
    .sort((x, y) => y.r.elo - x.r.elo);
  const max = rows[0].r.elo;
  const min = rows.at(-1)!.r.elo;
  return (
    <>
      <h1 className="text-2xl font-bold">Classement</h1>
      <p className="text-sm text-mute">Note Elo du modèle (1500 = moyenne au départ) — équipes avec au moins {MIN_MATCHES} matchs</p>
      <ul className="card mt-4 divide-y divide-line">
        {rows.map(({ t, r, ms }, i) => {
          const wins = ms.filter((x) => x.won).length;
          return (
            <li key={t.id}>
              <Link href={`/teams/${t.id}`} className="block px-4 py-3 active:bg-surface-2">
                <div className="flex items-center justify-between num">
                  <span><span className="mr-2 inline-block w-5 text-mute">{i + 1}</span>{t.name}</span>
                  <span className="font-semibold">{Math.round(r.elo)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 rounded-full bg-surface-2">
                    <div className="h-1.5 rounded-full" style={{ width: `${12 + (88 * (r.elo - min)) / (max - min)}%`, background: "var(--series-a)" }} />
                  </div>
                  <span className="w-20 text-right text-xs text-mute num">{wins}V-{ms.length - wins}D</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
