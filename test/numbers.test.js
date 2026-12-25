// @vitest-environment node
import { expect, test } from "vitest";
import { withinLimits } from "../lib/numbers.js";

test("withinLimits holds numbers, leaves blanks and words, and treats a missing limit as open", () => {
  const held = [["12", { min: 0, max: "10" }], [-3, { min: 0 }], [99, { min: 0 }], ["", { min: 1 }], [null, { min: 1 }], ["Auto", { min: 1 }], [99, { max: 10, free: true }]];
  expect(held.map(([v, limits]) => withinLimits(v, limits))).toEqual([10, 0, 99, "", null, "Auto", 99]);
});
