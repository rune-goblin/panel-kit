import { beforeEach, expect, test } from "vitest";
import { drawSection, field, kit, openSheet } from "./panel.js";

let app, heard;
beforeEach(() => {
  app = openSheet();
  heard = [];
  for (const kind of ["input", "change"]) app.form.addEventListener(kind, ev => { if (ev.target.name) heard.push([kind, ev.target.name, ev.target.value]); });
});
const { ui } = kit;

const draw = control => drawSection(app, ui.row("Row", "", control));
const pointer = (el, kind, x, more = {}) => el.dispatchEvent(new MouseEvent(kind, { bubbles: true, cancelable: true, clientX: x, buttons: kind === "pointerup" ? 0 : 1, ...more }));
function drag(box, ...stops) {
  pointer(box, "pointerdown", 100);
  for (const [x, more] of stops) pointer(document, "pointermove", 100 + x, more);
}
const drop = () => pointer(document, "pointerup", 0);

test("a drag steps the box as it moves and changes once, on release", () => {
  const box = field(draw(ui.number("n", 2, { step: 0.5 })), "n");
  drag(box, [8], [20]);
  expect(heard).toEqual([["input", "n", "3"], ["input", "n", "4.5"]]);
  drop();
  expect([box.value, heard.at(-1), heard.length, document.activeElement === box]).toEqual(["4.5", ["change", "n", "4.5"], 3, false]);
  pointer(document, "pointermove", 400);
  expect(box.value).toBe("4.5");
});

test("Foundry's own pointermove on the canvas leaves the drag going", () => {
  const box = field(draw(ui.number("n", 2, { step: 1 })), "n"), canvas = document.body.appendChild(document.createElement("canvas"));
  drag(box, [4]);
  pointer(canvas, "pointermove", 300, { buttons: 0 });
  canvas.remove();
  expect(heard).toEqual([["input", "n", "3"]]);
  pointer(document, "pointermove", 108);
  drop();
  expect(heard.slice(1)).toEqual([["input", "n", "4"], ["change", "n", "4"]]);
});

test("a click types in the box, and a drag in the box being typed in leaves its number", () => {
  const box = field(draw(ui.number("n", 2, { step: 1 })), "n");
  drag(box, [2]);
  drop();
  expect([document.activeElement === box, box.value, heard]).toEqual([true, "2", []]);
  drag(box, [80]);
  drop();
  expect([box.value, heard]).toEqual(["2", []]);
});

test("a blank box starts from its default", () => {
  const box = field(draw(ui.number("n", "", { step: 1, placeholder: 5 })), "n");
  drag(box, [-8]);
  expect(box.value).toBe("3");
});

test("Shift is ten times as fast and Alt a tenth", () => {
  const box = field(draw(ui.number("n", 0, { step: 1 })), "n");
  drag(box, [8, { shiftKey: true }]);
  expect(box.value).toBe("20");
  pointer(document, "pointermove", 112, { altKey: true });
  expect(box.value).toBe("20.1");
});

test("a range stops the drag, and turning back moves the number at once; no range, no stop", () => {
  const box = field(draw(ui.number("n", 9, { step: 1, min: 0, max: 10 })), "n");
  drag(box, [400], [396]);
  expect(box.value).toBe("9");
  drop();
  const open = field(draw(ui.number("o", 9, { step: 1 })), "o");
  drag(open, [400]);
  expect(open.value).toBe("109");
});

test("a linked pair moves together, by drag and by arrow key", () => {
  const section = draw(ui.pair(["x", 1], ["y", -1], { step: 0.05, link: true })), x = field(section, "x"), y = field(section, "y");
  section.querySelector(".pk-link").click();
  drag(x, [8]);
  expect([x.value, y.value]).toEqual(["1.1", "-1.1"]);
  drop();
  x.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }));
  expect([x.value, y.value]).toEqual(["1.15", "-1.15"]);
});

test("the box of a slider, plain or weighted, drags with its slider", () => {
  const plain = field(draw(ui.range("p", 2, { min: 0, max: 10, step: 1 })), "p");
  drag(plain, [12]);
  expect([plain.value, plain.closest(".pk-slide").querySelector(".pk-slider").value]).toEqual(["5", "5"]);
  drop();
  const weighted = field(draw(ui.range("w", 0.2, { min: 0, max: 100, step: 1, scale: 100, curve: { mid: 25 } })), "w"), { box, slider } = kit.weightedOf(weighted), before = Number(slider.value);
  heard = [];
  drag(box, [20]);
  expect([box.value, weighted.value, Number(slider.value) > before]).toEqual(["25", "0.25", true]);
  drop();
  expect(heard).toEqual([["input", "w", "0.25"], ["change", "w", "0.25"]]);
});

test("a weighted box that shows its end's word drags from that end", () => {
  const top = field(draw(ui.range("t", "", { min: 0, max: 40, step: 1, end: { at: "max", value: null, label: "None" } })), "t"), { box } = kit.weightedOf(top);
  drag(box, [-8]);
  expect(top.value).toBe("38");
});

test("a weighted box far up its range drags by a share of its number", () => {
  const options = { min: 0, max: 200, step: 0.1, free: true, curve: { mid: 20 } };
  const steps = [["a", 5, "5.2"], ["b", 60, "61"], ["c", 1000, "1020"], ["d", -1000, "-980"]].map(([name, from, to]) => {
    const { box } = kit.weightedOf(field(draw(ui.range(name, from, options)), name));
    drag(box, [8]);
    drop();
    return [box.value, to];
  });
  for (const [got, to] of steps) expect(got).toBe(to);
});

test("a disabled or read-only box stays as it is", () => {
  const box = field(draw(ui.number("n", 2, { step: 1 })), "n");
  box.readOnly = true;
  drag(box, [80]);
  drop();
  expect([box.value, document.activeElement === box]).toEqual(["2", false]);
});
