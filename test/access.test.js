import { afterEach, beforeEach, expect, test } from "vitest";
import { drawSection, field, kit, openSheet } from "./panel.js";

const { ui } = kit;
const press = (key, target = document.activeElement) => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

beforeEach(() => localStorage.clear());
afterEach(() => kit.menu.close());

test("every control has a name, and its hint describes it", () => {
  const section = drawSection(openSheet(), [
    ui.row("Range", "Hint", ui.range("a", 1, { min: 0, max: 2, step: 1 })), ui.row("Curve", "Hint", ui.range("b", 1, { min: 0, max: 9, step: 1, curve: { mid: 2 } })),
    ui.row("Scale", "", ui.pair(["x", 1], ["y", 1])), ui.row("Tint", "", ui.colour("c", "")), ui.row("On", "", ui.checkbox("d", true)), ui.row("Pick", "", ui.select("e", "", [["", "None"]]))
  ].join(""));
  const controls = [...section.querySelectorAll('input:not([hidden]), select')];
  expect(controls.filter(el => !el.labels?.length && !el.getAttribute("aria-label")).map(el => el.outerHTML)).toEqual([]);
  expect([field(section, "x"), field(section, "y")].map(el => el.getAttribute("aria-label"))).toEqual(["Scale X", "Scale Y"]);
  expect(field(section, "a").getAttribute("aria-description")).toBe("Hint");
});

test("a click on the (?) leaves the row's tick alone", () => {
  const section = drawSection(openSheet(), ui.row("On", "Hint", ui.checkbox("a", false)));
  section.querySelector(".pk-help").click();
  expect(field(section, "a").checked).toBe(false);
  section.querySelector("label").click();
  expect(field(section, "a").checked).toBe(true);
});

test("Enter and Space fold a section from its arrow", () => {
  const section = drawSection(openSheet(), ""), arrow = section.querySelector(".pk-chev");
  expect([arrow.tabIndex, arrow.getAttribute("role"), arrow.getAttribute("aria-expanded")]).toEqual([0, "button", "true"]);
  press("Enter", arrow);
  expect([section.classList.contains("pk-collapsed"), arrow.getAttribute("aria-expanded")]).toEqual([true, "false"]);
  press(" ", arrow);
  expect(section.classList.contains("pk-collapsed")).toBe(false);
});

test("a weighted slider says its value", () => {
  const section = drawSection(openSheet(), ui.row("A", "", ui.range("a", 0.4, { min: 0, max: 100, step: 1, unit: "%", scale: 100 })));
  expect(section.querySelector(".pk-wslider").getAttribute("aria-valuetext")).toBe("40 %");
});

test("the menu takes the arrows, and Escape gives focus back", async () => {
  const section = drawSection(openSheet(), ui.row("A", "", ui.number("a", 1)));
  field(section, "a").focus();
  kit.menu.open(0, 0, [{ label: "One", action() {} }, { label: "Off", disabled: true }, { label: "Two", action() {} }]);
  await new Promise(resolve => setTimeout(resolve));
  const at = () => document.activeElement.textContent;
  const seen = [at()];
  for (const key of ["ArrowDown", "ArrowDown", "End", "Home"]) { press(key); seen.push(at()); }
  expect(seen).toEqual(["One", "Two", "One", "Two", "One"]);
  press("Escape");
  expect(document.activeElement).toBe(field(section, "a"));
});
