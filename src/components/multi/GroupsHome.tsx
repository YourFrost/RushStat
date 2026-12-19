"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { SectionTitle } from "@/components/ui";
import { AuthForm } from "./AuthForm";
import { useSession } from "./useSession";

interface Group {
  id: string;
  name: string;
  invite_code: string;
}

export function GroupsHome({ initialCode = "" }: { initialCode?: string }) {
  const session = useSession();
  const router = useRouter();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState(initialCode);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    supabase()
      .from("groups")
      .select("id,name,invite_code")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) setErr(error.message);
        else setGroups(data as Group[]);
      });
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (!supabaseConfigured())
    return <p className="card mt-4 p-4 text-sm text-mute">Supabase n&apos;est pas configuré (voir .env.example).</p>;
  if (session === undefined) return <p className="mt-4 text-sm text-mute">Chargement…</p>;
  if (!session) return <AuthForm />;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const { data, error } = await supabase().from("groups").insert({ name: name.trim() }).select("id").single();
    if (error) return setErr(error.message);
    router.push(`/multi/${data.id}`);
  }
  async function join(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const { data, error } = await supabase().rpc("join_group", { code });
    if (error) return setErr(error.message.includes("invalid") ? "Code d'invitation invalide." : error.message);
    router.push(`/multi/${data}`);
  }

  const field = "w-full rounded-lg border border-line bg-surface-2 px-3 py-3 text-base outline-none focus:border-sa";
  return (
    <>
      <SectionTitle>Mes groupes</SectionTitle>
      {groups === null ? (
        <p className="text-sm text-mute">Chargement…</p>
      ) : groups.length === 0 ? (
        <p className="card p-4 text-sm text-mute">Aucun groupe pour l&apos;instant. Créez-en un ou rejoignez celui d&apos;un ami.</p>
      ) : (
        <ul className="card divide-y divide-line">
          {groups.map((g) => (
            <li key={g.id}>
              <Link href={`/multi/${g.id}`} className="flex justify-between px-4 py-3.5 active:bg-surface-2">
                <span className="font-medium">{g.name}</span>
                <span aria-hidden className="text-mute">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {err && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--bad)" }}>{err}</p>}

      <SectionTitle>Créer un groupe</SectionTitle>
      <form onSubmit={create} className="card flex gap-2 p-3">
        <input className={field} placeholder="Nom du groupe" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={40} required />
        <button className="rounded-lg bg-sa px-4 font-semibold text-black">Créer</button>
      </form>

      <SectionTitle>Rejoindre avec un code</SectionTitle>
      <form onSubmit={join} className="card flex gap-2 p-3">
        <input className={field} placeholder="Code d'invitation" value={code} onChange={(e) => setCode(e.target.value)} required autoCapitalize="none" />
        <button className="rounded-lg border border-line bg-surface-2 px-4 font-semibold">Rejoindre</button>
      </form>

      <button onClick={() => supabase().auth.signOut()} className="mt-8 text-sm text-mute underline">
        Se déconnecter ({session.user.email})
      </button>
    </>
  );
}
