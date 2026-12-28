import { beforeAll, beforeEach, expect, test } from "vitest";
import { createFoundryNumbers } from "../components/foundry-numbers.js";
import { field, openSheet, type } from "./panel.js";

const FIELDS = { alpha: {}, dim: {}, distance: { positive: true }, darkness: {}, elevation: {} };
const { dress } = createFoundryNumbers({ P: "pk", ranges: { elevation: { min: -50, max: 500, step: 5 } } });
const doc = { schema: { getField: name => FIELDS[name] } };
let app, heard;

beforeAll(() => {
  customElements.define("range-picker", class extends HTMLElement {
    #value;
    get value() { return this.#value ?? Number(this.getAttribute("value")); }
    set value(v) {
      this.#value = Number(v);
      for (const kind of ["input", "change"]) this.dispatchEvent(new Event(kind, { bubbles: true }));
    }
  });
});

const row = control => `<div class="form-group"><label for="f">Row</label><div class="form-fields">${control}</div></div>`;
beforeEach(() => {
  app = openSheet();
  app.form.innerHTML = [
    '<range-picker id="f" name="alpha" value="0.5" min="0" max="1" step="0.05"></range-picker>',
    '<input type="number" name="dim" value="6" min="0" step="0.01">',
    '<input type="number" name="distance" value="" min="0" step="any">',
    '<input type="number" name="darkness" value="0" min="0" max="1">',
    '<input type="number" name="elevation" value="5" step="any">',
    '<input type="number" name="flags.other.top" value="5" min="0" max="9" step="1">'
  ].map(row).join("");
  heard = [];
  for (const kind of ["input", "change"]) app.form.addEventListener(kind, ev => { if (ev.target.getAttribute("name")) heard.push([kind, ev.target.getAttribute("name"), ev.target.value]); });
});

const named = name => field(app.form, name);
const sweep = () => dress(doc, app.element);
const partsOf = name => { const row = named(name).closest(".form-group"); return { box: row.querySelector(".pk-wbox"), slider: row.querySelector(".pk-wslider") }; };
const pointer = (el, kind, x) => el.dispatchEvent(new MouseEvent(kind, { bubbles: true, cancelable: true, clientX: x, buttons: kind === "pointerup" ? 0 : 1 }));
function drag(box, by) {
  pointer(box, "pointerdown", 0);
  pointer(document, "pointermove", by);
  pointer(document, "pointerup", by);
}

test("a range picker becomes a slider and box with its range, and saves once at the end of a drag", () => {
  sweep();
  const { box, slider } = partsOf("alpha");
  expect([named("alpha").tagName, box.value, Number(slider.value), app.form.querySelector("label").htmlFor === box.id]).toEqual(["INPUT", "0.5", 0.5, true]);
  drag(box, 8);
  expect(heard).toEqual([["input", "alpha", "0.6"], ["change", "alpha", "0.6"]]);
  type(box, "7");
  expect(named("alpha").value).toBe("1");
});

test.each([["dim", 8, "8"], ["dim", -400, "0"], ["distance", 20, "5"], ["distance", -400, "0.1"], ["darkness", 8, "0.1"], ["darkness", 400, "1"]])("the number box %s stays in place, and a drag of %i px sets it to %s", (name, by, expected) => {
  sweep();
  expect([partsOf(name).slider, named(name).hidden]).toEqual([null, false]);
  drag(named(name), by);
  expect(named(name).value).toBe(expected);
});

test("a named range gives a number box a slider", () => {
  sweep();
  expect(partsOf("elevation").box.value).toBe("5");
});

test("a module's number stays as it was", () => {
  const before = named("flags.other.top").outerHTML;
  sweep();
  expect(named("flags.other.top").outerHTML).toBe(before);
});

test("a second time changes nothing", () => {
  sweep();
  const after = app.form.innerHTML;
  sweep();
  expect(app.form.innerHTML).toBe(after);
});

test("a box in a disabled fieldset stays still", () => {
  sweep();
  const fieldset = document.createElement("fieldset");
  fieldset.disabled = true;
  fieldset.append(...app.form.children);
  app.form.append(fieldset);
  drag(partsOf("alpha").box, 8);
  drag(named("dim"), 8);
  expect(heard).toEqual([]);
});
