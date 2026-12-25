import { expect, test } from "vitest";
import { drawSection, field, kit, openSheet, type } from "./panel.js";

const typed = (control, value) => {
  const section = drawSection(openSheet(), kit.ui.row("A", "", control));
  const input = field(section, "a"), handle = kit.weightedOf(input);
  type(handle?.box ?? input, value);
  return input.value;
};
const builders = {
  "a number box": opts => kit.ui.number("a", 5, { min: 0, max: 10, ...opts }),
  "a slider": opts => kit.ui.range("a", 5, { min: 0, max: 10, step: 1, ...opts }),
  "a weighted slider": opts => kit.ui.range("a", 5, { min: 0, max: 10, step: 1, curve: { mid: 2 }, ...opts })
};

for (const [name, build] of Object.entries(builders)) {
  test(`${name} takes a value past its limits back to the nearest`, () => {
    expect([typed(build(), "999"), typed(build(), "-3"), typed(build(), "7")]).toEqual(["10", "0", "7"]);
  });
}

test("free leaves a value past the slider's ends", () => {
  expect([typed(builders["a slider"]({ free: true }), "999"), typed(builders["a weighted slider"]({ free: true }), "999")]).toEqual(["999", "999"]);
});

test("limits are in shown units on a scaled slider", () => {
  expect(typed(kit.ui.range("a", 0.5, { min: 0, max: 100, step: 1, unit: "%", scale: 100 }), "250")).toBe("1");
});

test("the none end stays reachable outside the limits", () => {
  expect(typed(kit.ui.range("a", 5, { min: 1, max: 10, step: 1, end: { at: "max", value: 0, label: "Infinite" } }), "none")).toBe("0");
});

test("a value set on a weighted slider's field from code is held to the limits", () => {
  const section = drawSection(openSheet(), kit.ui.row("A", "", builders["a weighted slider"]()));
  kit.setFieldValue(field(section, "a"), 50);
  expect([field(section, "a").value, kit.weightedOf(field(section, "a")).box.value]).toEqual(["10", "10"]);
});

test("a stored value past the limits is left alone until it is edited", () => {
  const section = drawSection(openSheet(), kit.ui.row("A", "", kit.ui.range("a", 50, { min: 0, max: 10, step: 1, curve: { mid: 2 } })));
  expect(field(section, "a").value).toBe("50");
});
