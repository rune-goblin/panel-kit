import { clamp01, isNum, roundTo } from "./numbers.js";

const between = (v, lo, hi) => v > lo && v < hi;

/**
 * A weighted slider's scale: slider position p (0 at the left end, 1 at the right) ↔ value. Most of the travel can go on
 * the useful low range. Values past either end give the end's position.
 * - min, max: the values at the ends.
 * - mid: the value at halfway, or at `midAt` of the travel (none: linear). value = min + (max − min) · p^k. (A p² curve is
 *   mid at a quarter of the range.)
 * - zeroAt (with min < 0 < max): 0 sits at that part of the travel; above it the curve runs from 0 to max (mid still at
 *   halfway), below it a gentler one (exponent `below`) from 0 down to min.
 */
export function weightedScale({ min = 0, max = 1, mid, zeroAt, below = 1.5, midAt = 0.5 } = {}) {
  const lo = Number(min), hi = Number(max);
  return between(zeroAt, 0, 0.5) && between(0, lo, hi) ? throughZero({ lo, hi, mid, zeroAt, below }) : fromLow({ lo, hi, mid, midAt });
}

function throughZero({ lo, hi, mid, zeroAt: z, below }) {
  const halfway = (0.5 - z) / (1 - z);
  const k = isNum(mid) && between(mid, 0, hi) ? Math.log(mid / hi) / Math.log(halfway) : 1;
  const above = p => hi * ((p - z) / (1 - z)) ** k, under = p => lo * ((z - p) / z) ** below;
  return {
    value(given) { const p = clamp01(given); return p >= z ? above(p) : under(p); },
    position: v => (v >= 0 ? z + (1 - z) * Math.min(1, v / hi) ** (1 / k) : z - z * Math.min(1, v / lo) ** (1 / below))
  };
}

function fromLow({ lo, hi, mid, midAt }) {
  const span = hi - lo;
  const share = isNum(mid) && span > 0 ? (mid - lo) / span : 0.5;
  const k = between(share, 0, 1) ? Math.log(share) / Math.log(between(midAt, 0, 1) ? midAt : 0.5) : 1;
  return {
    value: p => lo + span * clamp01(p) ** k,
    position: v => (span > 0 ? clamp01((v - lo) / span) ** (1 / k) : 0)
  };
}

/** Steps finer near 0: 0.5 under 10, 1 under 50, 5 above (`snap: "near0"`). */
export function snapNear0(v) {
  const size = Math.abs(v);
  if (size < 10) return roundTo(v, 0.5);
  return roundTo(v, size < 50 ? 1 : 5);
}
