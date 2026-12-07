import { CAIRN_STONES, CAIRN_VIEWBOX } from "./logo";

/**
 * A thin accent bar across the top of the screen that creeps forward while a page loads,
 * so every navigation feels alive from the first frame. Pure CSS.
 */
export function TopProgress() {
  return <div aria-hidden className="looma-progress" />;
}

/**
 * Looma's loading animation: the Cairn stacking itself. A faint outline of the stack is there
 * from the first frame; stones drop onto it one by one from the bottom up with a small settle,
 * the stack sways once, then lifts away and begins again. A soft glow breathes behind it.
 * The words appear only if a load runs long. Pure CSS, and still for reduced motion.
 */
export function LoomaLoader({ size = 72, label = "Loading" }: { size?: number; label?: string }) {
  // Bottom stone first.
  const order = [...CAIRN_STONES].reverse();
  return (
    <div role="status" aria-live="polite" className="looma-loader flex flex-col items-center gap-5">
      <TopProgress />
      <div className="relative flex items-center justify-center" style={{ width: size * 1.9, height: size * 1.9 }}>
        <span aria-hidden className="looma-glow absolute inset-0 rounded-full" />
        <svg width={size} height={size} viewBox={CAIRN_VIEWBOX} aria-hidden className="relative overflow-visible text-accent">
          <g className="looma-ghost" fill="currentColor">
            {order.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <g className="looma-stack">
            {order.map((d, i) => (
              <path key={i} d={d} fill="currentColor" className="looma-stone" />
            ))}
          </g>
        </svg>
      </div>
      <span className="looma-slow text-sm text-muted">{label}…</span>
    </div>
  );
}
