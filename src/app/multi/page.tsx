import { Suspense } from "react";
import { GroupsHome } from "@/components/multi/GroupsHome";

async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  return <GroupsHome initialCode={typeof sp.join === "string" ? sp.join : ""} />;
}

export default function Multi(props: PageProps<"/multi">) {
  return (
    <>
      <h1 className="text-2xl font-bold">Mode Multi</h1>
      <p className="mt-1 text-sm text-mute">Pronostiquez les matchs entre amis. Les pronos se verrouillent au début de chaque match.</p>
      <Suspense fallback={<p className="mt-4 text-sm text-mute">Chargement…</p>}>
        <Home searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
