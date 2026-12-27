import { segmentDistance } from "./segment.js";

const CLIPPER_SCALE = 10;              // Clipper works in integers: 0.1 px

// Keep the part of flat polygon `flat` on one side of the line through o
// along (dx, dy): sign +1 keeps what lies counterclockwise of it (by atan2
// bearing), -1 clockwise. Sutherland-Hodgman, linear time.
function clipHalfPlane(flat, ox, oy, dx, dy, sign) {
  const out = [], n = flat.length;
  if (n < 6) return out;
  let px = flat[n - 2], py = flat[n - 1], ps = sign * (dx * (py - oy) - dy * (px - ox));
  for (let i = 0; i < n; i += 2) {
    const cx = flat[i], cy = flat[i + 1], cs = sign * (dx * (cy - oy) - dy * (cx - ox));
    if ((cs >= 0) !== (ps >= 0)) { const t = ps / (ps - cs); out.push(px + (cx - px) * t, py + (cy - py) * t); }
    if (cs >= 0) out.push(cx, cy);
    px = cx; py = cy; ps = cs;
  }
  return out;
}

const TAU = 2 * Math.PI;
const norm = a => ((a % TAU) + TAU) % TAU;

const boxOf = flat => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < flat.length; i += 2) { a = Math.min(a, flat[i]); b = Math.min(b, flat[i + 1]); c = Math.max(c, flat[i]); d = Math.max(d, flat[i + 1]); } return [a, b, c, d]; };
const meet = ([a, b, c, d], [e, f, g, h]) => a <= g && c >= e && b <= h && d >= f;

// The bearings a polygon covers from o: { s, w } (start, width); all round when it reaches round the eye. Every point
// counts: a strip seen from a lean point spreads wider about the token's centre than its wall.
function bearings(o, q) {
  const from = Math.atan2(q[1] - o.y, q[0] - o.x);
  let lo = 0, hi = 0, at = 0, last = from;
  for (let i = 2; i < q.length; i += 2) {
    const a = Math.atan2(q[i + 1] - o.y, q[i] - o.x);
    let d = norm(a - last); if (d > Math.PI) d -= TAU;
    at += d; last = a;
    lo = Math.min(lo, at); hi = Math.max(hi, at);
  }
  return hi - lo >= Math.PI ? { s: 0, w: TAU } : { s: norm(from + lo), w: hi - lo };
}
function overlaps(a, b) {
  for (const shift of [-TAU, 0, TAU]) if (a.s < b.s + shift + b.w && b.s + shift < a.s + a.w) return true;
  return false;
}

const SECTOR_OVERLAP = 1e-3;   // radians each sector reaches into its neighbours (no seams)

/**
 * A flat polygon [x, y, ...] minus the polygons `hidden`: [{ outer, holes }], or null when nothing is cut (draw the shape
 * as it is). C: ClipperLib, which Foundry has as a global.
 *
 * With the eye `origin`, the shape is first split into sectors around it, so Clipper sees only a slice of a many-sided line
 * of sight with the polygons that reach into it: a jagged 3000-point shape in one Clipper call took 90 ms. A polygon that
 * starts further from the eye than a slice reaches can't cut it, and is skipped.
 */
export function cutPolygon(points, hidden, origin, C) {
  if (!C || !hidden?.length || !(points?.length >= 6)) return null;
  const box = boxOf(points), used = hidden.filter(q => meet(boxOf(q), box));
  if (!used.length) return null;
  if (!origin) return difference([points], used, C);
  const pieces = [];
  const spans = used.map(q => bearings(origin, q));
  const nears = used.map(q => nearest(origin, q));
  const K = Math.min(Math.max(Math.ceil(points.length / 2 / 40), 16), 128), width = TAU / K;
  for (let k = 0; k < K; k++) {
    const t0 = k * width - SECTOR_OVERLAP, t1 = (k + 1) * width + SECTOR_OVERLAP;
    let slice = clipHalfPlane(points, origin.x, origin.y, Math.cos(t0), Math.sin(t0), 1);
    slice = clipHalfPlane(slice, origin.x, origin.y, Math.cos(t1), Math.sin(t1), -1);
    if (slice.length < 6) continue;
    const sector = { s: norm(t0), w: t1 - t0 };
    let reach = 0;
    for (let i = 0; i < slice.length; i += 2) reach = Math.max(reach, Math.hypot(slice[i] - origin.x, slice[i + 1] - origin.y));
    const clips = used.filter((q, i) => !(nears[i] > reach + 1) && overlaps(spans[i], sector));
    // A line of sight is one stretch along each bearing, so a slice of it
    // from the eye is a simple polygon: with nothing hidden in it, drawn as it is.
    if (!clips.length) { pieces.push({ outer: slice, holes: [] }); continue; }
    pieces.push(...difference([slice], clips, C));
  }
  return pieces;
}

// How far from o a polygon's outline starts.
function nearest(o, q) {
  let best = Infinity;
  for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) best = Math.min(best, segmentDistance(o, { x: q[j], y: q[j + 1] }, { x: q[i], y: q[i + 1] }));
  return best;
}

/** Pieces [{ outer, holes }] minus the polygons `hidden`, as pieces. */
export function subtract(pieces, hidden, C) {
  const boxes = hidden.map(boxOf);
  return pieces.flatMap(p => {
    if (!(p.outer?.length >= 6)) return [];
    const box = boxOf(p.outer), clips = hidden.filter((_, i) => meet(boxes[i], box));
    return clips.length ? difference([p.outer, ...p.holes], clips, C) : [p];
  });
}

// Clipper: subject (an outline, then its holes) minus clips, as [{ outer, holes }].
function difference(subject, clipFlats, C) {
  const toPath = flat => { const p = []; for (let i = 0; i + 1 < flat.length; i += 2) p.push({ X: Math.round(flat[i] * CLIPPER_SCALE), Y: Math.round(flat[i + 1] * CLIPPER_SCALE) }); return p; };
  const c = new C.Clipper();
  subject.forEach((flat, i) => {
    const path = toPath(flat);
    if (C.Clipper.Orientation(path) !== (i === 0)) path.reverse();   // holes turn the other way
    c.AddPath(path, C.PolyType.ptSubject, true);
  });
  // All turned the same way round: under the non-zero rule two overlapping polygons with opposite turns cancel, and their
  // overlap showed as seen (where a house's walls meet).
  const clips = clipFlats.map(toPath);
  for (const path of clips) if (!C.Clipper.Orientation(path)) path.reverse();
  c.AddPaths(clips, C.PolyType.ptClip, true);
  const tree = new C.PolyTree();
  if (!c.Execute(C.ClipType.ctDifference, tree, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero)) throw new Error("Clipper failed");
  const flat = path => path.flatMap(({ X, Y }) => [X / CLIPPER_SCALE, Y / CLIPPER_SCALE]);
  const out = [];
  const walk = node => {
    for (const outer of node.Childs()) {
      out.push({ outer: flat(outer.Contour()), holes: outer.Childs().map(h => flat(h.Contour())) });
      for (const hole of outer.Childs()) walk(hole);   // islands inside holes
    }
  };
  walk(tree);
  return out;
}
