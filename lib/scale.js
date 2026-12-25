import { isNum, roundTo } from "./numbers.js";

/**
 * A weighted slider's scale: slider position p (0 at the left end, 1 at the
 * right) ↔ value. Most of the travel can go on the useful low range.
 * - min, max: the values at the ends.
 * - mid: the value at halfway (none: linear). Exponent k = log((mid − min) ÷
 *   (max − min)) ÷ log 0.5; value = min + (max − min) · p^k. (A p² curve is mid
 *   at a quarter of the range.)
 * - zeroAt (with min < 0 < max): 0 sits at that part of the travel; above it
 *   the curve runs from 0 to max (mid still at halfway), below it a gentler one
 *   (exponent `below`, 1.5) from 0 down to min.
 * Values past either end give the end's position (the slider pins).
 */
export function weightedScale({ min = 0, max = 1, mid, zeroAt, below = 1.5, midAt = 0.5 } = {}) {
  const lo = Number(min), hi = Number(max);
  const clamp01 = p => Math.min(1, Math.max(0, p));
  if (zeroAt > 0 && zeroAt < 0.5 && lo < 0 && hi > 0) {
    const z = zeroAt, u = (0.5 - z) / (1 - z);
    const k = isNum(mid) && mid > 0 && mid < hi ? Math.log(mid / hi) / Math.log(u) : 1;
    return {
      value: p => { p = clamp01(p); return p >= z ? hi * ((p - z) / (1 - z)) ** k : lo * ((z - p) / z) ** below; },
      position: v => (v >= 0 ? z + (1 - z) * Math.min(1, v / hi) ** (1 / k) : z - z * Math.min(1, v / lo) ** (1 / below))
    };
  }
  const span = hi - lo;
  const frac = isNum(mid) && span > 0 ? (mid - lo) / span : 0.5;
  const at = midAt > 0 && midAt < 1 ? midAt : 0.5;   // where on the travel `mid` sits (0.5: halfway)
  const k = frac > 0 && frac < 1 ? Math.log(frac) / Math.log(at) : 1;
  return {
    value: p => lo + span * clamp01(p) ** k,
    position: v => (span > 0 ? clamp01((v - lo) / span) ** (1 / k) : 0)
  };
}

/** Steps finer near 0: 0.5 under 10, 1 under 50, 5 above (`snap: "near0"`). */
export const snapNear0 = v => { const a = Math.abs(v), st = a < 10 ? 0.5 : a < 50 ? 1 : 5; return roundTo(v, st); };
