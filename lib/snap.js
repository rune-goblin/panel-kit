const round = (v, d = 1000) => Math.round(v * d) / d;

/**
 * One axis of a move, snapped: the subject's middle onto the box's middle (0), and, when it isn't turned or tiled,
 * its near edge onto the start and its far edge onto the end. v: the offset as a share of the box; half: half the
 * subject's size as a share of the box; thr: how near counts (a share). → { to, at, label } or null.
 */
export function snapAxis(v, half, rotated, thr, labels = ["middle", "start", "end"]) {
  const c = [{ to: 0, at: 0.5, label: labels[0] }];
  if (!rotated) c.push({ to: half - 0.5, at: 0, label: labels[1] }, { to: 0.5 - half, at: 1, label: labels[2] });
  let best = null;
  for (const t of c) { const dd = Math.abs(v - t.to); if (dd <= thr && (!best || dd < best.dd)) best = { ...t, dd }; }
  return best ? { to: round(best.to), at: best.at, label: best.label } : null;
}

/** A rotation turned by `by` degrees, kept within ±180; with snap, landing on multiples of `by`. */
export function turn(r, by, snap) {
  let n = snap ? Math.round((Number(r) + by) / Math.abs(by)) * Math.abs(by) : Number(r) + by;
  if (n > 180) n -= 360;
  if (n < -180) n += 360;
  return round(n);
}

/** A scale × f, its sign kept; with snap, landing on ±1 as it passes it. */
export function scaleStep(s, f, snap) {
  s = Number(s) || 0;
  let n = s * f;
  if (snap && (Math.abs(s) - 1) * (Math.abs(n) - 1) < 0) n = Math.sign(s || 1);
  return round(n);
}

/**
 * Snapping to steps (1.10.0): the nearest multiple of `step` (from `origin`) within `thr` of v, or null. For a drag in
 * shares of an image: step 0.25 (quarter images) divided by how big the image shows (its Scale), so a zoomed-in image
 * snaps in quarters of what you see, not of a whole frame.
 */
export function snapGrid(v, step, thr, origin = 0) {
  if (!(step > 0)) return null;
  const t = origin + Math.round((v - origin) / step) * step;
  return Math.abs(v - t) <= thr ? Math.round(t * 1e9) / 1e9 : null;
}

/** The nearest value in `targets` within `thr` of v (or null). */
export function snapTo(v, targets, thr) {
  let best = null;
  for (const t of targets ?? []) { const d = Math.abs(v - t); if (d <= thr && (best === null || d < Math.abs(v - best))) best = t; }
  return best;
}
