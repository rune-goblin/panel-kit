import { expect, test } from "vitest";
import { drawSection, field, kit, openSheet } from "./panel.js";

const drawn = (description, values = {}) => {
  const section = drawSection(openSheet(), kit.rows.fields("", values, [{ key: "a", min: 0, max: 1, step: 0.1, default: 0.5, ...description }]));
  const input = field(section, "a");
  return { input, handle: kit.weightedOf(input), slider: section.querySelector('input[type="range"]') };
};

test("a plain slider shows its default while it is blank", () => {
  const { input, handle, slider } = drawn({});
  expect(handle).toBeNull();
  expect([input.value, input.placeholder, slider.value]).toEqual(["", "0.5", "0.5"]);
});

test("mid puts its value at the slider's middle", () => {
  expect(drawn({ max: 10, mid: 2 }).handle.valueAt(0.5)).toBeCloseTo(2);
});

test("scale keeps mid, in shown units, and the field keeps the unscaled value", () => {
  const { input, handle } = drawn({ scale: 100, mid: 0.2, step: 0.01, unit: "%" }, { a: 0.4 });
  expect(handle.valueAt(0.5)).toBeCloseTo(20);
  expect(handle.valueAt(1)).toBe(100);
  expect([handle.box.value, input.value]).toEqual(["40", "0.4"]);
});

test("scale shows the default in shown units", () => {
  expect(drawn({ scale: 100 }).handle.box.placeholder).toBe("50");
});

test("none keeps mid, and its far right is blank", () => {
  const { input, handle } = drawn({ max: 10, mid: 2, none: true, default: null });
  expect(handle.valueAt(0.5)).toBeCloseTo(2);
  expect(handle.valueAt(1)).toBeNull();
  expect([input.value, handle.box.value]).toEqual(["", "a_none"]);
});

test("none and scale work together", () => {
  const { handle } = drawn({ scale: 100, none: true, default: null }, { a: 0.4 });
  expect(handle.box.value).toBe("40");
  expect(handle.valueAt(1)).toBeNull();
});

test("symmetric puts 0 in the middle", () => {
  const { handle } = drawn({ min: -10, max: 10, mid: 2, symmetric: true, default: 0 });
  expect(handle.valueAt(0.5)).toBe(0);
  expect(handle.valueAt(0.75)).toBeCloseTo(-handle.valueAt(0.25));
});
