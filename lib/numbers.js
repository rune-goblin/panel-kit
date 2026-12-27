/** @param {unknown} v @returns {v is null | undefined | ""} */
export const blank = v => v === null || v === undefined || v === "";
/** A number, or text that reads as one ("Auto", "" and booleans don't). @param {unknown} v */
export const isNum = v => !blank(v) && typeof v !== "boolean" && Number.isFinite(Number(v));
/** @param {number} v @param {number} st */
export const roundTo = (v, st) => Math.round(Math.round(v / st) * st * 1e6) / 1e6;
/** @template T @param {unknown} v @param {T} fallback */
export const numberOr = (v, fallback) => (!blank(v) && Number.isFinite(Number(v)) ? Number(v) : fallback);
/** @param {number} v @param {number} min @param {number} max */
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
/** @param {number} v */
export const clamp01 = v => clamp(v, 0, 1);
/** A field's number held to its limits: a blank or a word stays as it is, and a limit that is no number is open. @param {any} v @param {{ min?: unknown, max?: unknown, free?: boolean }} limits */
export function withinLimits(v, { min, max, free = false }) {
  if (free || !isNum(v)) return v;
  return clamp(Number(v), numberOr(min, -Infinity), numberOr(max, Infinity));
}
/**
 * A drag's step for a number that starts at v: `least`, or about a hundredth of v where that is more (1, 2 or 5 × a power
 * of ten), so that a drag moves a large number by a share of it.
 * @param {number} v @param {number} least
 */
export function stepNear(v, least) {
  const want = Math.abs(v) / 100;
  if (!(want > least)) return least;
  const ten = 10 ** Math.floor(Math.log10(want)), lead = want / ten;
  return roundTo((lead < 2 ? 1 : lead < 5 ? 2 : 5) * ten, 1e-9);
}
