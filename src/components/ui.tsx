import Link from "next/link";
import { Team } from "@/lib/types";
import { pct } from "@/lib/stats";

/** Two-sided probability bar. Team A = blue, team B = orange, fixed. Labels carry identity too. */
export function ProbBar({ a, b, pA, low, high }: { a: Team; b: Team; pA: number; low?: number; high?: number }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between num">
        <span className="text-2xl font-semibold">{pct(pA)}</span>
        <span className="text-2xl font-semibold">{pct(1 - pA)}</span>
      </div>
      <div className="relative flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`${a.name} ${pct(pA)}, ${b.name} ${pct(1 - pA)}`}>
        <div style={{ width: `${pA * 100}%`, background: "var(--series-a)" }} />
        <div style={{ width: `${(1 - pA) * 100}%`, background: "var(--series-b)" }} />
      </div>
      <div className="mt-1.5 flex justify-between text-sm">
        <span>{a.name}</span>
        <span>{b.name}</span>
      </div>
      {low !== undefined && high !== undefined && (
        <p className="mt-1 text-center text-xs text-mute num">
          Fourchette ({a.tag}) : {pct(low)} – {pct(high)}
        </p>
      )}
    </div>
  );
}

export function FormStrip({ results }: { results: boolean[] }) {
  return (
    <div className="flex gap-1.5" aria-label="Forme récente">
      {results.map((w, i) => (
        <span
          key={i}
          title={w ? "Victoire" : "Défaite"}
          className="flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold text-black"
          style={{ background: w ? "var(--good)" : "var(--bad)" }}
        >
          {w ? "V" : "D"}
        </span>
      ))}
    </div>
  );
}

/** Horizontal bars for win rate per map. Shows n so thin samples are visible. */
export function MapBars({ rows }: { rows: { map: string; w: number; l: number; n: number }[] }) {
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const rate = r.n ? r.w / r.n : 0;
        return (
          <li key={r.map} className="text-sm">
            <div className="mb-1 flex justify-between num">
              <span>{r.map}</span>
              <span className="text-mute">
                {r.n ? `${pct(rate)} · ${r.w}V-${r.l}D` : "—"}
                {r.n > 0 && r.n < 5 && " · peu de données"}
              </span>
            </div>
            <div className="h-2 rounded-full bg-surface-2">
              <div className="h-2 rounded-full" style={{ width: `${rate * 100}%`, background: "var(--series-a)", opacity: r.n < 5 ? 0.45 : 1 }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-mute">{children}</h2>;
}

export function TeamLink({ team }: { team: Team }) {
  return (
    <Link href={`/teams/${team.id}`} className="font-medium underline-offset-2 hover:underline">
      {team.name}
    </Link>
  );
}
