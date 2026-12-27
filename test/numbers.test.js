// @vitest-environment node
import { expect, test } from "vitest";
import { stepNear, withinLimits } from "../lib/numbers.js";

test("withinLimits holds numbers, leaves blanks and words, and treats a missing limit as open", () => {
  const held = [["12", { min: 0, max: "10" }], [-3, { min: 0 }], [99, { min: 0 }], ["", { min: 1 }], [null, { min: 1 }], ["Auto", { min: 1 }], [99, { max: 10, free: true }]];
  expect(held.map(([v, limits]) => withinLimits(v, limits))).toEqual([10, 0, 99, "", null, "Auto", 99]);
});

test("stepNear keeps the least step near 0 and takes about a hundredth of a large number", () => {
  expect([0, 5, 10.5, 25, 60, 199, 200, 1000, -1000, 123456].map(v => stepNear(v, 0.1))).toEqual([0.1, 0.1, 0.1, 0.2, 0.5, 1, 2, 10, 10, 1000]);
  expect(stepNear(80, 1)).toBe(1);
});
