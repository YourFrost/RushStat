import { Suspense } from "react";
import { getContext, MIN_MATCHES, provider } from "@/lib/data";
import { predict } from "@/lib/model/predict";
import { GroupView, MatchInfo } from "@/components/multi/GroupView";

async function Group({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Real data: make sure the Multi `matches` table is fresh (throttled to once / 10 min server-side,
  // idempotent, best-effort: a failure must never break the page).
  if (!provider.isDemo) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (url && key) {
      await fetch(`${url}/functions/v1/pandascore?action=sync`, {
        headers: { Authorization: `Bearer ${key}`, apikey: key },
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      }).catch(() => {});
    }
  }
  const { matches, ratings, teamById } = await getContext();
  const reliable = (t: string) => (ratings.get(t)?.matches ?? 0) >= MIN_MATCHES;
  const info: Record<string, MatchInfo> = {};
  for (const m of matches) {
    if (m.status !== "upcoming" || !reliable(m.teamA) || !reliable(m.teamB)) continue;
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
