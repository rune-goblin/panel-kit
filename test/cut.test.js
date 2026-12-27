// @vitest-environment node
import ClipperLib from "clipper-lib";
import { describe, expect, it, test } from "vitest";
import { cutPolygon, subtract } from "../lib/cut.js";

const O = { x: 0, y: 0 };
const square = [-2000, -2000, 2000, -2000, 2000, 2000, -2000, 2000];
const cut = (points, hidden, origin = null) => cutPolygon(points, hidden, origin, ClipperLib);

const area = flat => { let s = 0; for (let i = 0; i < flat.length; i += 2) { const j = (i + 2) % flat.length; s += flat[i] * flat[j + 1] - flat[j] * flat[i + 1]; } return Math.abs(s) / 2; };
const inside = (flat, x, y) => {
  let c = false;
  for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) if ((flat[i + 1] > y) !== (flat[j + 1] > y) && x < (flat[j] - flat[i]) * (y - flat[i + 1]) / (flat[j + 1] - flat[i + 1]) + flat[i]) c = !c;
  return c;
};
const drawn = (pieces, x, y) => pieces.some(p => inside(p.outer, x, y) && !p.holes.some(h => inside(h, x, y)));

/** Points on a grid where the pieces and `shape` minus `hidden` disagree. */
function wrong(pieces, shape, hidden) {
  let n = 0;
  for (let x = -1990; x < 2000; x += 37) for (let y = -1990; y < 2000; y += 41) if (drawn(pieces, x, y) !== (inside(shape, x, y) && !hidden.some(q => inside(q, x, y)))) n++;
  return n;
}
/** The strip behind the wall a-b seen from o, out to k times its distance. */
const strip = (o, a, b, k) => [...a, ...b, ...[b, a].flatMap(([x, y]) => [o.x + (x - o.x) * k, o.y + (y - o.y) * k])];

describe("a shape minus a strip", () => {
  const behind = strip(O, [-500, 200], [500, 200], 2);
  it("in sectors about the eye: exactly the shape without the strip", () => {
    expect(wrong(cut(square, [behind], O), square, [behind])).toBe(0);
  });
  it("in one piece, with no eye given: the area that is left", () => {
    const left = cut(square, [behind]).reduce((s, p) => s + area(p.outer) - p.holes.reduce((t, h) => t + area(h), 0), 0);
    expect(left).toBeCloseTo(4000 * 4000 - area(behind), 0);
  });
  it("a strip inside one sector is a hole in its piece", () => {
    const small = [-310, 1450, -210, 1450, -210, 1520, -310, 1520], pieces = cut(square, [small], O);
    expect(pieces.some(p => p.holes.length === 1)).toBe(true);
    expect([drawn(pieces, -260, 1485), drawn(pieces, -260, 1400)]).toEqual([false, true]);
  });
  it("a strip seen from a lean point is cut out to its ends, past the bearings of its wall", () => {
    const leant = strip({ x: 0, y: 37.57 }, [-100, 60], [100, 60], 9.9);
    expect(wrong(cut(square, [leant], O), square, [leant])).toBe(0);
  });
  it("a strip past the shape's edge changes nothing in sight", () => {
    const near = [-2000, -2000, 2000, -2000, 2000, 800, -2000, 800], far = strip(O, [-500, 700], [500, 700], 2);
    expect(wrong(cut(near, [behind, far], O), near, [behind, far])).toBe(0);
  });
});

test("nothing to cut, a shape of no size, or no Clipper: null", () => {
  const away = [5000, 5000, 5100, 5000, 5100, 5100, 5000, 5100];
  expect([cut(square, []), cut(square, undefined), cut(square, [away]), cut([0, 0, 1, 1], [square]), cutPolygon(square, [square], O, null)]).toEqual([null, null, null, null, null]);
});

test("a polygon of any shape, with many points, a notch, or one that reaches round the eye", () => {
  const star = [], ring = [];
  for (let i = 0; i < 24; i++) star.push(900 + Math.cos(i / 12 * Math.PI) * (i % 2 ? 250 : 500), 700 + Math.sin(i / 12 * Math.PI) * (i % 2 ? 250 : 500));
  for (let i = 0; i <= 20; i++) ring.push(Math.cos(i / 20 * 5.5) * 600, Math.sin(i / 20 * 5.5) * 600);
  for (let i = 20; i >= 0; i--) ring.push(Math.cos(i / 20 * 5.5) * 400, Math.sin(i / 20 * 5.5) * 400);
  for (const shape of [star, ring]) expect(wrong(cut(square, [shape], O), square, [shape])).toBe(0);
});

// Two strips with opposite turns cancelled each other under Clipper's non-zero rule, and their overlap showed as seen.
describe("overlapping strips where a house's walls meet", () => {
  const eye = { x: 490, y: 722 }, k = 56 / 36, house = [0, 0, 3000, 0, 3000, 2000, 0, 2000];
  const west = strip(eye, [1083, 387], [1083, 903], k), north = strip(eye, [1083, 387], [1600, 387], k), reversed = strip(eye, [1600, 387], [1083, 387], k);
  it.each([["the same turn", north, eye], ["the same turn, in one piece", north, null], ["opposite turns", reversed, eye], ["opposite turns, in one piece", reversed, null]])("%s", (_, other, origin) => {
    const pieces = cut(house, [west, other], origin);
    expect([[1300, 300], [1200, 600], [1500, 300], [1500, 600]].map(([x, y]) => drawn(pieces, x, y))).toEqual([false, false, false, true]);
  });
});

describe("pieces minus polygons", () => {
  const hole = [-100, -100, 100, -100, 100, 100, -100, 100], bar = [0, -300, 400, -300, 400, 300, 0, 300];
  it("keeps the holes a piece had, whichever way they turn", () => {
    for (const had of [hole, [-100, 100, 100, 100, 100, -100, -100, -100]]) expect(wrong(subtract([{ outer: square, holes: [had] }], [bar], ClipperLib), square, [hole, bar])).toBe(0);
  });
  it("leaves a piece alone where no polygon reaches it, and drops one with no size", () => {
    const piece = { outer: hole, holes: [] }, away = [900, 900, 950, 900, 950, 950];
    expect(subtract([piece, { outer: [0, 0, 1, 1], holes: [] }], [away], ClipperLib)).toEqual([piece]);
  });
});
