// @vitest-environment node
import { expect, test } from "vitest";
import { SliderTravel } from "../lib/travel.js";

const at = (range, places) => { const travel = new SliderTravel({ step: 1, end: null, ...range }); return places.map(p => travel.valueAt(p)); };

test("no curve is a straight line in steps", () => {
  expect(at({ min: 0, max: 10 }, [0, 0.26, 0.5, 1])).toEqual([0, 3, 5, 10]);
});

test("a curve puts mid halfway", () => {
  expect(at({ min: 0, max: 100, curve: { mid: 20 } }, [0, 0.5, 1])).toEqual([0, 20, 100]);
});

test("a curve that starts far from its first step has no dead stretch", () => {
  const travel = new SliderTravel({ min: 0, max: 1, step: 0.05, curve: { mid: 0.1 }, end: null });
  expect([travel.valueAt(0), travel.valueAt(0.03), travel.valueAt(0.5)]).toEqual([0, 0.05, 0.1]);
  expect(travel.position(0.05)).toBeLessThan(0.04);
});

test("a symmetric curve has 0 in the middle and mirrors", () => {
  expect(at({ min: -90, max: 90, curve: { mid: 20, symmetric: true } }, [0, 0.25, 0.5, 0.75, 1])).toEqual([-90, -20, 0, 20, 90]);
});

test("zeroAt places 0 along the travel", () => {
  expect(at({ min: -10, max: 100, curve: { mid: 5 }, zeroAt: 0.15 }, [0, 0.15, 0.5, 1])).toEqual([-10, 0, 5, 100]);
});

test("an end that means none gives its value, and is found again", () => {
  const travel = new SliderTravel({ min: 0, max: 100, step: 1, curve: { mid: 20 }, end: { at: "max", value: null } });
  expect([travel.valueAt(1), travel.valueAt(0.5), travel.position(null), travel.position("")]).toEqual([null, 20, 1, 1]);
});

test.each([
  { min: 0, max: 100, curve: { mid: 20 } }, { min: -90, max: 90, curve: { mid: 20, symmetric: true } },
  { min: -10, max: 100, curve: { mid: 5 }, zeroAt: 0.15 }, { min: 0, max: 100, curve: { mid: 20 }, end: { at: "min", value: 0 } }
])("every step is found again where it sits: %o", range => {
  const travel = new SliderTravel({ step: 1, end: null, ...range });
  for (let v = range.min; v <= range.max; v++) expect(travel.valueAt(travel.position(v))).toBeCloseTo(v, 6);
});
