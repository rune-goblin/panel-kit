import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { field, kit, openSheet } from "./panel.js";

const STATES = { CLOSING: -2, CLOSED: -1, RENDERED: 2 };

/** A sheet that closes as Foundry's does: its state turns to CLOSING, and its element stays until the animation ends. */
class Sheet {
  static RENDER_STATES = STATES;
  state = STATES.RENDERED;
  saved = [];
  constructor() {
    Object.assign(this, openSheet());
    this.form.innerHTML = `<fieldset class="pk-section"><input name="a"></fieldset>`;
    this.form.addEventListener("change", ev => this.saved.push([this.state, ev.target.value]));
  }
  async close() {
    await null;
    this.state = STATES.CLOSING;
    await new Promise(done => setTimeout(done, 1000));
    this.state = STATES.CLOSED;
    this.element.remove();
  }
}

let sheet, control;
const step = value => { control.setRaw("a", value, "input"); control.commitSoon(); };

beforeEach(() => {
  vi.useFakeTimers();
  sheet = new Sheet();
  control = kit.preview.define({}).bind(sheet, { root: field(sheet.form, "a").parentElement });
});
afterEach(() => vi.useRealTimers());

test("a step commits once, after the last one", () => {
  step("1");
  step("2");
  expect(sheet.saved).toEqual([]);
  vi.advanceTimersByTime(300);
  expect(sheet.saved).toEqual([[STATES.RENDERED, "2"]]);
});

test("a step made just before close is saved while the sheet is open", async () => {
  step("1");
  sheet.close();
  await vi.advanceTimersByTimeAsync(2000);
  expect(sheet.saved).toEqual([[STATES.RENDERED, "1"]]);
});

test("a closing sheet gets no change", async () => {
  sheet.close();
  await vi.advanceTimersByTimeAsync(10);
  step("1");
  await vi.advanceTimersByTimeAsync(2000);
  expect(sheet.saved).toEqual([]);
});

test("a step is dropped when the document was deleted", async () => {
  step("1");
  sheet.close({ renderContext: "deleteWall" });
  await vi.advanceTimersByTimeAsync(2000);
  expect(sheet.saved).toEqual([]);
});
