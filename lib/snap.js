const round = (v, d = 1000) => Math.round(v * d) / d;

/**
 * One axis of a move, snapped: the subject's middle onto the box's middle (0), its near edge onto the start and its
 * far edge onto the end. v: the offset as a share of the box; half: half the subject's size as a share of the box;
 * middleOnly: for a turned or tiled subject, which has no edges to line up; near: how near counts (a share);
 * labels: the words for each. → { to, at, label } or null.
 */
export function snapAxis(v, { half, near, middleOnly = false, labels = ["middle", "start", "end"] }) {
  const middle = { to: 0, at: 0.5, label: labels[0] };
  const edges = [{ to: half - 0.5, at: 0, label: labels[1] }, { to: 0.5 - half, at: 1, label: labels[2] }];
  let best = null, least = Infinity;
  for (const target of middleOnly ? [middle] : [middle, ...edges]) {
    const distance = Math.abs(v - target.to);
    if (distance > near || distance >= least) continue;
    best = target;
    least = distance;
  }
  return best && { ...best, to: round(best.to) };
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
  const from = Number(s) || 0, to = from * f;
  const passesOne = (Math.abs(from) - 1) * (Math.abs(to) - 1) < 0;
  return round(snap && passesOne ? Math.sign(from || 1) : to);
}

/**
 * The nearest multiple of `step` (from `origin`) within `thr` of v, or null. For a drag in shares of an image, a step of
 * 0.25 ÷ its Scale snaps in quarters of what the user sees.
 */
export function snapGrid(v, step, thr, origin = 0) {
  if (!(step > 0)) return null;
  const t = origin + Math.round((v - origin) / step) * step;
  return Math.abs(v - t) <= thr ? Math.round(t * 1e9) / 1e9 : null;
}
