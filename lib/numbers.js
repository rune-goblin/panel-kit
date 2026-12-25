export const blank = v => v === null || v === undefined || v === "";
/** A number, or text that reads as one ("Auto", "" and booleans don't). */
export const isNum = v => !blank(v) && typeof v !== "boolean" && Number.isFinite(Number(v));
export const roundTo = (v, st) => Math.round(Math.round(v / st) * st * 1e6) / 1e6;
export const numberOr = (v, fallback) => (!blank(v) && Number.isFinite(Number(v)) ? Number(v) : fallback);
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const clamp01 = v => clamp(v, 0, 1);
/** A field's number held to its limits: a blank or a word stays as it is, and a limit that is no number is open. */
export function withinLimits(v, { min, max, free = false }) {
  if (free || !isNum(v)) return v;
  return clamp(Number(v), numberOr(min, -Infinity), numberOr(max, Infinity));
}
