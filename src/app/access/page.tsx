import { Suspense } from "react";

async function Form({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : "/";
  const error = sp.e === "1";
  return (
    <form action="/api/access" method="post" className="card mt-6 space-y-3 p-4">
      <input type="hidden" name="next" value={next} />
      <input
        name="password"
        type="password"
        placeholder="Mot de passe"
        autoComplete="current-password"
        required
        autoFocus
        className="w-full rounded-lg border border-line bg-surface-2 px-3 py-3 text-base outline-none focus:border-sa"
      />
      {error && (
        <p role="alert" className="text-sm" style={{ color: "var(--bad)" }}>
          Mot de passe incorrect.
        </p>
      )}
      <button className="w-full rounded-lg bg-sa py-3 font-semibold text-black">Entrer</button>
    </form>
  );
}

export default function AccessPage(props: PageProps<"/access">) {
  return (
    <div className="pt-10">
      <h1 className="text-2xl font-bold">RushStat</h1>
      <p className="mt-1 text-sm text-mute">Accès réservé aux proches. Entrez le mot de passe partagé.</p>
      <Suspense fallback={null}>
        <Form searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
