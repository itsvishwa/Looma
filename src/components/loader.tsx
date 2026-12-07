/**
 * Looma's loading animation: the Weave mark "weaving" itself. Each thread brightens in turn,
 * upright threads first, then the crossing ones. Pure CSS (no client JS).
 * It fades in after a short delay so quick loads never flash a spinner, and holds still
 * for people who prefer reduced motion.
 */
const THREADS = [
  "M113 91V128.4A11 11 0 0 0 124 139.4H159.2A11 11 0 0 0 170.2 128.4V91A28.6 28.6 0 0 0 113 91Z",
  "M113 251.6V421A28.6 28.6 0 0 0 170.2 421V251.6A11 11 0 0 0 159.2 240.6H124A11 11 0 0 0 113 251.6Z",
  "M227.4 91V260.4A11 11 0 0 0 238.4 271.4H273.6A11 11 0 0 0 284.6 260.4V91A28.6 28.6 0 0 0 227.4 91Z",
  "M227.4 383.6V421A28.6 28.6 0 0 0 284.6 421V383.6A11 11 0 0 0 273.6 372.6H238.4A11 11 0 0 0 227.4 383.6Z",
  "M341.8 91V128.4A11 11 0 0 0 352.8 139.4H388A11 11 0 0 0 399 128.4V91A28.6 28.6 0 0 0 341.8 91Z",
  "M341.8 251.6V421A28.6 28.6 0 0 0 399 421V251.6A11 11 0 0 0 388 240.6H352.8A11 11 0 0 0 341.8 251.6Z",
  "M73.4 161.4H194.4A11 11 0 0 1 205.4 172.4V207.6A11 11 0 0 1 194.4 218.6H73.4A28.6 28.6 0 0 1 73.4 161.4Z",
  "M317.6 161.4H438.6A28.6 28.6 0 0 1 438.6 218.6H317.6A11 11 0 0 1 306.6 207.6V172.4A11 11 0 0 1 317.6 161.4Z",
  "M73.4 293.4H80A11 11 0 0 1 91 304.4V339.6A11 11 0 0 1 80 350.6H73.4A28.6 28.6 0 0 1 73.4 293.4Z",
  "M203.2 293.4H308.8A11 11 0 0 1 319.8 304.4V339.6A11 11 0 0 1 308.8 350.6H203.2A11 11 0 0 1 192.2 339.6V304.4A11 11 0 0 1 203.2 293.4Z",
  "M432 293.4H438.6A28.6 28.6 0 0 1 438.6 350.6H432A11 11 0 0 1 421 339.6V304.4A11 11 0 0 1 432 293.4Z",
];

export function LoomaLoader({ size = 56, label = "Loading" }: { size?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="looma-loader flex flex-col items-center gap-4">
      <svg width={size} height={size} viewBox="44 62 424 388" aria-hidden className="text-accent">
        {THREADS.map((d, i) => (
          <path key={i} d={d} fill="currentColor" className="looma-thread" style={{ animationDelay: `${i * 110}ms` }} />
        ))}
      </svg>
      <span className="text-sm text-muted">{label}…</span>
    </div>
  );
}
