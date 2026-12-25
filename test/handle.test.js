import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { layOut, openCard, pointer } from "./foundry.js";
import { field, kit } from "./panel.js";

let card, asked;
const x = () => field(card.sheet.element, "x").value;
const key = (name, keys) => {
  const ev = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...keys });
  card.canvas.dispatchEvent(ev);
  return ev.defaultPrevented;
};
const scroll = (deltaY, keys) => card.canvas.dispatchEvent(new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true, ...keys }));

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = "";
  layOut();
  asked = [];
  const note = what => (control, info) => { asked.push([what, info]); };
  card = openCard(kit.preview.define({
    card: { snap: true },
    draw: () => ({ inner: { x: 50, y: 60, w: 100, h: 200 }, scale: 2 }),
    handle: {
      begin: control => ({ x: control.num("x") }),
      drag: (control, move) => { asked.push(["drag", move]); control.set({ x: move.state.x + move.tx }); return { snapText: "middle" }; },
      end: note("end"), scale: note("scale"), turn: note("turn"),
      nudge: (control, step) => (step.x ? false : control.set({ y: step.y }))
    }
  }));
  card.control.card.draw();
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

test("a drag moves in scene units, shows its snap and saves once, at its end", () => {
  const chip = card.sheet.element.querySelector(".pk-pv-chip");
  pointer(card.canvas, "down", 100, 100);
  pointer(card.canvas, "move", 110, 100);
  pointer(card.canvas, "move", 140, 120, { altKey: true });
  const [, last] = asked.at(-1);
  expect({ tx: last.tx, ty: last.ty, sx: last.sx, sy: last.sy, snap: last.snap }).toEqual({ tx: 20, ty: 10, sx: 0.4, sy: 0.1, snap: false });
  expect(asked[0][1].snap).toBe(true);
  expect([x(), chip.textContent, chip.hidden, card.saved]).toEqual(["20", "middle", false, []]);
  pointer(card.canvas, "up", 140, 120);
  expect([asked.at(-1)[0], chip.hidden, card.saved]).toEqual(["end", true, [["x", "20"]]]);
});

test("a card with no width of its own fills its box", () => {
  const { control, canvas } = openCard(kit.preview.define({ card: { width: null }, draw: () => ({ inner: { x: 0, y: 0, w: 1, h: 1 } }) }));
  control.card.draw();
  expect(canvas.width).toBe(200);
});

test("live decides whether an edit outside the section redraws, and nothing means no", async () => {
  const redraws = async live => {
    const { sheet, control } = openCard(kit.preview.define({}));
    control.impl.live = live;
    const seen = vi.fn();
    control.subscribe(seen);
    sheet.element.insertAdjacentHTML("beforeend", "<input>");
    sheet.element.lastElementChild.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(50);
    return seen.mock.calls.length;
  };
  expect([await redraws(undefined), await redraws(() => true), await redraws(() => undefined)]).toEqual([1, 1, 0]);
});

test("a second press ends the first drag", () => {
  pointer(card.canvas, "down", 100);
  pointer(card.canvas, "move", 110);
  pointer(card.canvas, "down", 110);
  expect(card.saved).toEqual([["x", "5"]]);
});

test("a scroll scales, and turns with Shift", () => {
  scroll(-1);
  scroll(1, { shiftKey: true });
  scroll(1, { shiftKey: true, altKey: true });
  expect(asked.map(([what, { dir, by }]) => [what, dir, by])).toEqual([["scale", 1, undefined], ["turn", -1, -15], ["turn", -1, -1]]);
});

test("a key the handle refuses stays the browser's", () => {
  expect([key("ArrowUp"), key("ArrowLeft"), key("a")]).toEqual([true, false, false]);
  vi.advanceTimersByTime(300);
  expect(card.saved).toEqual([["y", "-1"]]);
});
