"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/domain/dates";

export interface LinePoint {
  /** "YYYY-MM-DD" or "YYYY-MM". */
  x: string;
  y: number;
}

const PAD = { top: 16, right: 16, bottom: 26, left: 64 };

function xLabel(x: string, monthly: boolean) {
  return monthly ? formatDate(`${x}-01`, { month: "short", year: "2-digit" }) : formatDate(x, { day: "numeric", month: "short" });
}

/** Round "nice" tick values covering [min, max]. */
function ticks(min: number, max: number, count = 4): number[] {
  if (min === max) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 0.001; v += step) out.push(Math.round(v));
  return out;
}

/**
 * One calm line: 2px stroke, a 10% wash, hairline grid, a crosshair that snaps to the nearest point,
 * and the latest value labelled at the end. Money in minor units.
 */
export function LineChart({
  points,
  currency,
  height = 220,
  label,
  zeroLine = false,
}: {
  points: LinePoint[];
  currency: string;
  height?: number;
  /** Accessible name, e.g. "Net worth by month". */
  label: string;
  /** Draw a stronger line at zero (for balances that may dip below it). */
  zeroLine?: boolean;
}) {
  const id = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the real width so text and strokes stay their true size on every screen.
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const monthly = points[0]?.x.length === 7;

  const geo = useMemo(() => {
    const ys = points.map((p) => p.y);
    let min = Math.min(...ys, zeroLine ? 0 : Infinity);
    let max = Math.max(...ys, zeroLine ? 0 : -Infinity);
    if (min === max) {
      min -= Math.abs(min) * 0.1 || 100;
      max += Math.abs(max) * 0.1 || 100;
    }
    const t = ticks(min, max);
    const lo = Math.min(min, t[0]);
    const hi = Math.max(max, t.at(-1)!);
    const innerW = W - PAD.left - PAD.right;
    const innerH = height - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
    const y = (v: number) => PAD.top + innerH - ((v - lo) / (hi - lo || 1)) * innerH;
    const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join("");
    const baseY = y(Math.max(lo, Math.min(hi, 0 >= lo && 0 <= hi ? 0 : lo)));
    const area = `${line}L${x(points.length - 1).toFixed(1)},${baseY}L${x(0).toFixed(1)},${baseY}Z`;
    return { t: t.filter((v) => v >= lo && v <= hi), x, y, line, area, lo, hi };
  }, [points, height, zeroLine, W]);

  if (points.length === 0) return null;

  // Short axis labels, with just enough decimals that no two ticks read the same (2.35M, 2.4M…).
  const digits = [1, 2, 3].find((d) => new Set(geo.t.map((v) => formatMoney(v, currency, { compact: true, compactDigits: d }))).size === geo.t.length) ?? 3;
  const compact = (v: number) => formatMoney(v, currency, { compact: true, compactDigits: digits });
  const last = points.length - 1;
  const xTickIdx = points.length <= 2 ? points.map((_, i) => i) : [0, Math.floor(last / 2), last];
  const active = hover ?? null;

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(geo.x(i) - px) < Math.abs(geo.x(best) - px)) best = i;
    setHover(best);
  }

  const tipLeft = active === null ? 0 : (geo.x(active) / W) * 100;

  return (
    <div ref={boxRef} className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${height}`}
        className="block w-full touch-pan-y select-none"
        height={height}
        role="img"
        aria-label={`${label}. Latest: ${formatMoney(points[last].y, currency)}.`}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <clipPath id={`${id}-clip`}>
            <rect x={PAD.left} y={0} width={W - PAD.left - PAD.right + 8} height={height} />
          </clipPath>
        </defs>
        {/* Grid and y ticks */}
        {geo.t.map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={geo.y(v)}
              y2={geo.y(v)}
              stroke={zeroLine && v === 0 ? "var(--muted)" : "var(--line)"}
              strokeWidth={1}
              opacity={zeroLine && v === 0 ? 0.6 : 1}
            />
            <text x={PAD.left - 8} y={geo.y(v)} dy="0.32em" textAnchor="end" className="fill-[var(--muted)] text-[11px] tabular-nums">
              {compact(v)}
            </text>
          </g>
        ))}
        {/* X ticks */}
        {xTickIdx.map((i) => (
          <text
            key={i}
            x={geo.x(i)}
            y={height - 6}
            textAnchor={i === 0 && points.length > 1 ? "start" : i === last && points.length > 1 ? "end" : "middle"}
            className="fill-[var(--muted)] text-[11px]"
          >
            {xLabel(points[i].x, monthly)}
          </text>
        ))}
        <g clipPath={`url(#${id}-clip)`}>
          <path d={geo.area} fill="var(--accent)" opacity={0.1} />
          <path d={geo.line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        </g>
        {/* Crosshair */}
        {active !== null && (
          <line x1={geo.x(active)} x2={geo.x(active)} y1={PAD.top} y2={height - PAD.bottom} stroke="var(--muted)" strokeWidth={1} opacity={0.5} />
        )}
        {/* End dot (or hovered point) with a surface ring */}
        <circle
          cx={geo.x(active ?? last)}
          cy={geo.y(points[active ?? last].y)}
          r={4.5}
          fill="var(--accent)"
          stroke="var(--surface)"
          strokeWidth={2}
        />
      </svg>
      {active !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap rounded-xl bg-ink px-3 py-1.5 text-xs text-surface shadow-soft"
          style={{ left: `clamp(60px, ${tipLeft}%, calc(100% - 60px))` }}
        >
          <span className="opacity-70">{monthly ? formatDate(`${points[active].x}-01`, { month: "long", year: "numeric" }) : formatDate(points[active].x, { weekday: "short", day: "numeric", month: "short" })}</span>{" "}
          <span className="font-medium tabular-nums">{formatMoney(points[active].y, currency)}</span>
        </div>
      )}
    </div>
  );
}

/** A tiny trend line for a stat: no axes, the latest point marked. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null;
  const w = 120;
  const h = 32;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i: number) => 2 + (i / (values.length - 1)) * (w - 8);
  const y = (v: number) => 4 + (h - 8) * (1 - (v - min) / (max - min || 1));
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} aria-hidden>
      <path d={d} fill="none" stroke="var(--muted)" strokeOpacity={0.6} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(values.at(-1)!)} r={3.5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
    </svg>
  );
}
