// @vitest-environment node
import { expect, test } from "vitest";
import { scaleStep, snapAxis, snapGrid, turn } from "../lib/snap.js";

const SIDE = { half: 0.2, near: 0.02 };

test("snapAxis lands on the middle and the edges, and on the middle alone once turned", () => {
  expect([snapAxis(0.01, SIDE), snapAxis(-0.29, SIDE), snapAxis(-0.29, { ...SIDE, middleOnly: true })].map(hit => hit?.label)).toEqual(["middle", "start", undefined]);
});

test("turn wraps at 180 and lands on multiples", () => {
  expect([turn(175, 15, false), turn(-170, -15, false), turn(7, 15, true)]).toEqual([-170, 175, 15]);
});

test("scaleStep keeps the sign and lands on 1 as it passes", () => {
  expect([scaleStep(-2, 1.5, false), scaleStep(0.9, 1.5, true), scaleStep(-0.9, 1.5, true)]).toEqual([-3, 1, -1]);
});

test("snapGrid gives null out of reach", () => {
  expect([snapGrid(0.26, 0.25, 0.02), snapGrid(0.3, 0.25, 0.02)]).toEqual([0.25, null]);
});
