/**
 * The Looma mark, "Cairn": three smooth stones balanced on each other, so accounts, cards and
 * savings stack into one steady whole. Filled with `currentColor`.
 * Below 32px it uses the pixel-aligned 16px drawing (no tilt, whole-pixel gaps).
 */
export const CAIRN_VIEWBOX = "40 38 432 432";
/** Stones from top to bottom. */
export const CAIRN_STONES = [
  "M163.97 99.88A85 47.5 -6 1 0 333.03 82.12A85 47.5 -6 1 0 163.97 99.88Z",
  "M123.85 215.89A145 62.5 4 1 0 413.15 236.11A145 62.5 4 1 0 123.85 215.89Z",
  "M56.27 401.47A200 75 -3 1 0 455.73 380.53A200 75 -3 1 0 56.27 401.47Z",
];
const CAIRN_SMALL = "M3.8 2.5A3.2 1.5 0 1 0 10.2 2.5A3.2 1.5 0 1 0 3.8 2.5ZM3.4 7A5.2 2 0 1 0 13.8 7A5.2 2 0 1 0 3.4 7ZM0.5 12.5A7.5 2.5 0 1 0 15.5 12.5A7.5 2.5 0 1 0 0.5 12.5Z";

export function LoomaSymbol({ size = 28, className }: { size?: number; className?: string }) {
  const small = size < 32;
  return (
    <svg width={size} height={size} viewBox={small ? "0 0 16 16" : CAIRN_VIEWBOX} className={className} aria-hidden fill="currentColor">
      <path d={small ? CAIRN_SMALL : CAIRN_STONES.join("")} />
    </svg>
  );
}
