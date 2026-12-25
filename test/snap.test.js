// @vitest-environment node
import { expect, test } from "vitest";
import { scaleStep, snapAxis, snapGrid, snapTo, turn } from "../lib/snap.js";

test("snapAxis lands on the middle and the edges, and on the middle alone once turned", () => {
  expect([snapAxis(0.01, 0.2, false, 0.02), snapAxis(-0.29, 0.2, false, 0.02), snapAxis(-0.29, 0.2, true, 0.02)].map(hit => hit?.label)).toEqual(["middle", "start", undefined]);
});

test("turn wraps at 180 and lands on multiples", () => {
  expect([turn(175, 15, false), turn(-170, -15, false), turn(7, 15, true)]).toEqual([-170, 175, 15]);
});

test("scaleStep keeps the sign and lands on 1 as it passes", () => {
  expect([scaleStep(-2, 1.5, false), scaleStep(0.9, 1.5, true), scaleStep(-0.9, 1.5, true)]).toEqual([-3, 1, -1]);
});

test("snapGrid and snapTo give null out of reach", () => {
  expect([snapGrid(0.26, 0.25, 0.02), snapGrid(0.3, 0.25, 0.02), snapTo(5.1, [1, 5], 0.2), snapTo(3, [1, 5], 0.2)]).toEqual([0.25, null, 5, null]);
});
