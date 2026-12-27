import { segmentDistance } from "./segment.js";

/** The share of the lean at distance d (px) from a wall or ledge: 1 at it, 0 at rangePx, smoothstep between. */
export function leanFade(d, rangePx) {
  if (!(rangePx > 0)) return 1;
  const s = Math.min(Math.max(1 - d / rangePx, 0), 1);
  return s * s * (3 - 2 * s);
}

/**
 * Where an eye at `o` leans to. A head leans to one place and sees every wall from there, so walls that meet at a corner
 * line up. Each low wall in range pulls straight toward its own line, because a pull toward its nearest point would go
 * sideways near a neighbour's end. The pull is weighted by the square of its fade, so nearer walls lead. The distance comes
 * from the nearest wall alone, times how well the pulls agree: walls on one straight line agree fully, so walking along them
 * changes nothing; walls on opposite sides cancel.
 * segs: [{ a, b }], the low walls or ledges that lean counts for.
 */
export function eyeLeanPoint(o, segs, reach, rangePx) {
  if (!(reach > 0) || !segs?.length) return { x: o.x, y: o.y };
  let nx = 0, ny = 0, sw = 0, nearest = 0, closest = Infinity;
  for (const { a, b } of segs) {
    const d = segmentDistance(o, a, b);
    const f = leanFade(d, rangePx);
    if (!(f > 0)) continue;
    closest = Math.min(closest, d);
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (!(len > 0)) continue;
    let px = -dy / len, py = dx / len;
    const side = (a.x - o.x) * px + (a.y - o.y) * py;
    if (Math.abs(side) < 1e-9) continue;   // on the wall's own line: no side to lean to
    if (side < 0) { px = -px; py = -py; }
    const w = f * f;
    nx += w * px; ny += w * py; sw += w;
    nearest = Math.max(nearest, f);
  }
  const pull = Math.hypot(nx, ny);
  const agree = sw > 0 ? pull / sw : 0;
  if (!(agree > 1e-6)) return { x: o.x, y: o.y };
  // Capped at the nearest wall: an eye crossing a wall leans less and less,
  // then grows back on the far side, where an uncapped lean would jump across.
  const k = Math.min(reach * nearest * agree, closest) / pull;
  return { x: o.x + nx * k, y: o.y + ny * k };
}
