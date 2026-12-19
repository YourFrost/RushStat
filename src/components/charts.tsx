"use client";
import { useRef, useState } from "react";

export interface Series {
  name: string;
  color: string;
  points: { x: number; y: number; label?: string }[];
}

const W = 360;
const H = 210;
const M = { l: 38, r: 10, t: 10, b: 24 };

/** Line chart with crosshair; works with touch (pointer events). */
export function LineChart({ series, yLabel }: { series: Series[]; yLabel: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [cx, setCx] = useState<number | null>(null);
  const all = series.flatMap((s) => s.points);
  if (all.length === 0) return <p className="text-sm text-mute">Pas encore de données.</p>;
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs);
  const pad = Math.max(10, (Math.max(...ys) - Math.min(...ys)) * 0.15);
  const y0 = Math.floor((Math.min(...ys) - pad) / 10) * 10;
  const y1 = Math.ceil((Math.max(...ys) + pad) / 10) * 10;
  const sx = (x: number) => M.l + ((x - x0) / (x1 - x0)) * (W - M.l - M.r);
  const sy = (y: number) => H - M.b - ((y - y0) / (y1 - y0)) * (H - M.t - M.b);
  const yTicks = [0, 1, 2, 3].map((i) => Math.round(y0 + ((y1 - y0) * i) / 3));
  const xTicks = [0, 0.5, 1].map((f) => x0 + (x1 - x0) * f);
  const fmt = (t: number) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setCx(Math.min(Math.max(px, M.l), W - M.r));
  };
  const xv = cx === null ? null : x0 + ((cx - M.l) / (W - M.l - M.r)) * (x1 - x0);
  const at = (s: Series) => {
    if (xv === null) return null;
    let best = s.points[0];
    for (const p of s.points) if (p.x <= xv) best = p;
    return best;
  };

  return (
    <figure>
      <div className="mb-1 flex min-h-5 flex-wrap items-center gap-x-4 text-xs text-mute num" aria-live="polite">
        {xv === null ? (
          <span>Touchez le graphique pour lire les valeurs</span>
        ) : (
          <>
            <span>{fmt(xv)}</span>
            {series.map((s) => (
              <span key={s.name} className="text-ink">
                <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: s.color }} />
                {s.name} {at(s)?.y}
              </span>
            ))}
          </>
        )}
      </div>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={`${yLabel} dans le temps : ${series.map((s) => s.name).join(", ")}`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setCx(null)}
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={W - M.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={M.l - 6} y={sy(t) + 3} textAnchor="end" fontSize={10} fill="var(--text-secondary)" className="num">
              {t}
            </text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={i} x={sx(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} fontSize={10} fill="var(--text-secondary)">
            {fmt(t)}
          </text>
        ))}
        {series.map((s) => (
          <polyline
            key={s.name}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            points={s.points.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ")}
          />
        ))}
        {cx !== null && (
          <>
            <line x1={cx} x2={cx} y1={M.t} y2={H - M.b} stroke="var(--text-secondary)" strokeWidth={1} strokeDasharray="3 3" />
            {series.map((s) => {
              const p = at(s);
              return p ? (
                <circle key={s.name} cx={sx(p.x)} cy={sy(p.y)} r={4.5} fill={s.color} stroke="var(--surface-1)" strokeWidth={2} />
              ) : null;
            })}
          </>
        )}
      </svg>
      {series.length > 1 && (
        <figcaption className="mt-1 flex gap-4 text-xs text-mute">
          {series.map((s) => (
            <span key={s.name}>
              <span className="mr-1 inline-block h-0.5 w-4 align-middle" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

/** Reliability diagram: predicted vs observed win rate per bin. Dot size = sample size. */
export function CalibrationChart({ bins }: { bins: { predicted: number; observed: number; n: number }[] }) {
  const S = 300;
  const m = 34;
  const sx = (v: number) => m + v * (S - m - 10);
  const sy = (v: number) => S - m - v * (S - m - 10);
  const data = bins.filter((b) => b.n > 0);
  const maxN = Math.max(...data.map((b) => b.n), 1);
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="mx-auto w-full max-w-xs" role="img" aria-label="Courbe de calibration : probabilité prédite contre fréquence observée">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={m} x2={S - 10} y1={sy(t)} y2={sy(t)} stroke="var(--line)" />
          <text x={m - 6} y={sy(t) + 3} fontSize={10} textAnchor="end" fill="var(--text-secondary)" className="num">{t * 100}%</text>
          <text x={sx(t)} y={S - m + 14} fontSize={10} textAnchor="middle" fill="var(--text-secondary)" className="num">{t * 100}%</text>
        </g>
      ))}
      <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="var(--text-secondary)" strokeDasharray="4 4" />
      <text x={S - 12} y={sy(0) - 6} textAnchor="end" fontSize={10} fill="var(--text-secondary)">prédit</text>
      <text x={m + 4} y={14} fontSize={10} fill="var(--text-secondary)">observé</text>
      <polyline fill="none" stroke="var(--series-a)" strokeWidth={2} points={data.map((b) => `${sx(b.predicted)},${sy(b.observed)}`).join(" ")} />
      {data.map((b, i) => (
        <circle key={i} cx={sx(b.predicted)} cy={sy(b.observed)} r={4 + 6 * Math.sqrt(b.n / maxN)} fill="var(--series-a)" stroke="var(--surface-1)" strokeWidth={2}>
          <title>{`Prédit ${(b.predicted * 100).toFixed(0)} % → observé ${(b.observed * 100).toFixed(0)} % (${b.n} matchs)`}</title>
        </circle>
      ))}
    </svg>
  );
}
