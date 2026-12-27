// @vitest-environment node
import { describe, expect, it, test } from "vitest";
import { eyeLeanPoint, leanFade } from "../lib/lean.js";
import { nearestShare, segmentDistance } from "../lib/segment.js";

const RANGE = 400;
const seg = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
const O = { x: 0, y: 0 };

test("the distance to a segment, at its middle, past its end and for one of no length", () => {
  const far = [seg(-5, 7, 5, 7), seg(3, 4, 9, 4), seg(3, 4, 3, 4)].map(({ a, b }) => segmentDistance(O, a, b));
  expect(far).toEqual([7, 5, 5]);
  expect(nearestShare(O, { x: -1, y: 2 }, { x: 3, y: 2 })).toBe(0.25);
});

test("the lean is full at a wall, half at half the range, and gone at the range; range 0 never fades", () => {
  expect([0, 200, 400, 600].map(d => leanFade(d, RANGE))).toEqual([1, 0.5, 0, 0]);
  expect(leanFade(100, RANGE)).toBeGreaterThan(0.8);
  expect(leanFade(600, 0)).toBe(1);
});

describe("an eye beside a run of low walls on one line", () => {
  const run = [[200, 550], [550, 950], [950, 1300]].map(([x0, x1]) => seg(x0, 500, x1, 500));
  const points = [];
  for (let x = 300; x <= 1200; x += 25) points.push({ x, p: eyeLeanPoint({ x, y: 620 }, run, 40, RANGE) });

  it("leans the same everywhere along it", () => {
    const ys = points.map(({ p }) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1e-9);
    expect(ys[0]).toBeLessThan(600);
  });
  it("is never pulled sideways", () => {
    for (const { x, p } of points) expect(Math.abs(p.x - x)).toBeLessThan(1e-9);
  });
});

test("into an L corner the eye leans toward both walls evenly", () => {
  const p = eyeLeanPoint({ x: 180, y: 180 }, [seg(0, 100, 400, 100), seg(100, 0, 100, 400)], 40, RANGE);
  expect(p.x).toBeLessThan(180);
  expect(p.x).toBeCloseTo(p.y, 6);
});

test("between two walls, with no walls and with no reach there is no lean", () => {
  const both = [seg(-500, -60, 500, -60), seg(-500, 60, 500, 60)];
  expect(eyeLeanPoint(O, both, 40, RANGE).y).toBeCloseTo(0, 6);
  expect([eyeLeanPoint(O, [], 40, RANGE), eyeLeanPoint(O, both.slice(1), 0, RANGE)]).toEqual([O, O]);
});

test("an eye crossing two walls a pixel at a time never jumps", () => {
  const walls = [seg(0, 500, 1000, 500), seg(0, 580, 1000, 580)];
  let prev = null, jump = 0;
  for (let y = 440; y <= 640; y++) {
    const p = eyeLeanPoint({ x: 500, y }, walls, 45, RANGE);
    if (prev) jump = Math.max(jump, Math.hypot(p.x - prev.x, p.y - prev.y));
    prev = p;
  }
  expect(jump).toBeLessThan(3);
});
