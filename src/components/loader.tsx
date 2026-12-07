import { CAIRN_STONES, CAIRN_VIEWBOX } from "./logo";

/**
 * Looma's loading animation: the Cairn stacking itself. Stones settle one by one from the
 * bottom up, rest for a moment, then all lift away together and the stack begins again. Pure CSS.
 * It fades in after a short delay so quick loads never flash, and holds still for reduced motion.
 */
export function LoomaLoader({ size = 56, label = "Loading" }: { size?: number; label?: string }) {
  // Bottom stone first.
  const order = [...CAIRN_STONES].reverse();
  return (
    <div role="status" aria-live="polite" className="looma-loader flex flex-col items-center gap-4">
      <svg width={size} height={size} viewBox={CAIRN_VIEWBOX} aria-hidden className="overflow-visible text-accent">
        {order.map((d, i) => (
          <path key={i} d={d} fill="currentColor" className="looma-stone" />
        ))}
      </svg>
      <span className="text-sm text-muted">{label}…</span>
    </div>
  );
}
