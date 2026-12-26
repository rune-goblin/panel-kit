import { expect, test } from "vitest";
import { drawSection, field, kit, openSheet, type } from "./panel.js";

const RANGE = { min: 0, max: 100, step: 1 };
const draw = (opts, value = "") => {
  const sheet = openSheet(), section = drawSection(sheet, kit.ui.row("A", "", kit.ui.range("a", value, { ...RANGE, ...opts })));
  const input = field(section, "a");
  return { sheet, section, input, handle: kit.weightedOf(input), control: kit.preview.define({}).bind(sheet, { root: section }) };
};
const arrowUp = box => box.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));

test.each([["plain", {}, 5], ["weighted", { curve: { mid: 20 } }, 5], ["scaled", { scale: 100 }, 0.05]])("a blank %s slider reports its default, in the field's units", (name, opts, expected) => {
  const { input, control } = draw({ placeholder: 5, ...opts });
  expect([kit.fieldValue(input), kit.valueInForce(input), control.num("a")]).toEqual([null, expected, expected]);
});

test("a blank slider whose blank means none has no default", () => {
  const { input } = draw({ placeholder: 5, curve: { mid: 20 }, end: { at: "max", value: null, label: "∞" } });
  expect([kit.valueInForce(input), kit.weightedOf(input).box.value]).toEqual([null, "∞"]);
});

test("a new default moves a blank slider, and the arrows step from it", () => {
  const { input, handle } = draw({ curve: { mid: 20 } });
  handle.setDefault(50);
  expect([handle.box.placeholder, kit.valueInForce(input), Number(handle.slider.value)]).toEqual(["50", 50, expect.closeTo(handle.position(50), 3)]);
  arrowUp(handle.box);
  expect(input.value).toBe("51");
  type(handle.box, "");
  handle.setDefault(null);
  expect([handle.box.placeholder, kit.valueInForce(input)]).toEqual(["", null]);
});

test("a new default leaves a set value alone", () => {
  const { input, handle } = draw({ curve: { mid: 20 } }, 7);
  handle.setDefault(50);
  expect([input.value, handle.box.value]).toEqual(["7", "7"]);
});

test("a rest that is no number gives way to the default, on every slider", () => {
  const at = opts => { const { section, handle } = draw({ rest: "Auto", placeholder: 20, ...opts }); return handle ? handle.valueAt(Number(handle.slider.value)) : Number(section.querySelector(".pk-slider").value); };
  expect([at({}), at({ curve: { mid: 20 } })]).toEqual([20, 20]);
});

test("a unit takes markup, and is read aloud without it", () => {
  const { section, handle } = draw({ unit: kit.raw("m<sup>2</sup>"), curve: { mid: 20 } }, 7);
  expect([section.querySelector(".pk-unit").innerHTML, handle.slider.getAttribute("aria-valuetext")]).toEqual(["m<sup>2</sup>", "7 m2"]);
});

test("a new range moves the slider and holds the next value", () => {
  const { input, handle } = draw({ curve: { mid: 20 } }, 50);
  handle.setRange(0, 60);
  expect(Number(handle.slider.value)).toBeCloseTo(handle.position(50), 3);
  type(handle.box, "80");
  expect(input.value).toBe("60");
});

test("the menu resets a weighted field to its default", () => {
  const { section, input } = draw({ placeholder: 5, curve: { mid: 20 } }, 40);
  kit.menu.basic(section);
  section.querySelector(".pk-row").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  return new Promise(done => setTimeout(done)).then(() => {
    [...document.querySelectorAll(".pk-field-menu button")].find(button => /reset/i.test(button.textContent)).click();
    expect([input.value, kit.valueInForce(input)]).toEqual(["", 5]);
  });
});

test("a box that shows a word hides its unit, and a number brings it back", () => {
  const { input, handle } = draw({ unit: "ft", curve: { mid: 20 }, end: { at: "max", value: null, label: "∞" } });
  const isWord = () => handle.box.classList.contains("pk-wbox-word");
  expect([isWord(), handle.slider.getAttribute("aria-valuetext")]).toEqual([true, "∞"]);
  type(handle.box, "5");
  expect([input.value, isWord(), handle.slider.getAttribute("aria-valuetext")]).toEqual(["5", false, "5 ft"]);
});

test.each([["Standing", true], [0, false]])("a dial or a plain box whose default is %s", (placeholder, isWord) => {
  const section = drawSection(openSheet(), kit.ui.row("A", "", kit.ui.dial("a", "", { placeholder }) + kit.ui.number("b", "", { unit: "ft", placeholder })));
  expect(["a", "b"].map(name => field(section, name).hasAttribute("data-pk-word-default"))).toEqual([isWord, isWord]);
});
