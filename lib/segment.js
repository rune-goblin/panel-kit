/** The point of segment a-b nearest `o`, as a share of a->b (0..1). */
export function nearestShare(o, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? ((o.x - a.x) * dx + (o.y - a.y) * dy) / L2 : 0;
  return Math.min(Math.max(t, 0), 1);
}

export function segmentDistance(o, a, b) {
  const t = nearestShare(o, a, b);
  return Math.hypot(a.x + (b.x - a.x) * t - o.x, a.y + (b.y - a.y) * t - o.y);
}
