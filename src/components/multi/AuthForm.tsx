"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";

export function AuthForm() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "err" | "info"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const sb = supabase();
    if (mode === "login") {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) setMsg({ kind: "err", text: error.message });
    } else {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { display_name: name.trim() } },
      });
      if (error) setMsg({ kind: "err", text: error.message });
      else if (!data.session)
        setMsg({ kind: "info", text: "Compte créé. Confirmez votre adresse via l'e-mail reçu, puis connectez-vous." });
    }
    setBusy(false);
  }

  const field = "w-full rounded-lg border border-line bg-surface-2 px-3 py-3 text-base outline-none focus:border-sa";
  return (
    <form onSubmit={submit} className="card mt-4 space-y-3 p-4">
      <div className="flex rounded-lg bg-surface-2 p-1 text-sm" role="tablist">
        {(["login", "signup"] as const).map((m) => (
          <button
            type="button"
            key={m}
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`flex-1 rounded-md py-2 ${mode === m ? "bg-surface-1 font-medium" : "text-mute"}`}
          >
            {m === "login" ? "Connexion" : "Créer un compte"}
          </button>
        ))}
      </div>
      {mode === "signup" && (
        <input className={field} placeholder="Pseudo (2–30 caractères)" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={30} required autoComplete="nickname" />
      )}
      <input className={field} type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      <input className={field} type="password" placeholder="Mot de passe (8 caractères min.)" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete={mode === "login" ? "current-password" : "new-password"} />
      {msg && (
        <p role="alert" className="text-sm" style={{ color: msg.kind === "err" ? "var(--bad)" : "var(--text-secondary)" }}>
          {msg.text}
        </p>
      )}
      <button disabled={busy} className="w-full rounded-lg bg-sa py-3 font-semibold text-black disabled:opacity-60">
        {busy ? "…" : mode === "login" ? "Se connecter" : "Créer mon compte"}
      </button>
    </form>
  );
}
