import { Suspense } from "react";
import { getContext } from "@/lib/data";
import { predict } from "@/lib/model/predict";
import { GroupView, MatchInfo } from "@/components/multi/GroupView";

async function Group({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { matches, ratings, teamById } = await getContext();
  const info: Record<string, MatchInfo> = {};
  for (const m of matches) {
    if (m.status !== "upcoming") continue;
    const a = teamById.get(m.teamA)!;
    const b = teamById.get(m.teamB)!;
    info[m.id] = {
      a: { name: a.name, tag: a.tag },
      b: { name: b.name, tag: b.tag },
      pA: predict(ratings, m.teamA, m.teamB, m.bestOf).pA,
    };
  }
  return <GroupView groupId={id} info={info} />;
}

export default function GroupPage(props: PageProps<"/multi/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-mute">Chargement…</p>}>
      <Group params={props.params} />
    </Suspense>
  );
}
