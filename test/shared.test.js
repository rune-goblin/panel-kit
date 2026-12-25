// @vitest-environment node
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { clamp, clamp01, numberOr } from "../lib/numbers.js";
import { intersectRect } from "../lib/rect.js";
import { deepFreeze } from "../lib/freeze.js";
import { createReport } from "../lib/report.js";
import { dropTarget, keepAfter, keepBefore, keepFirst, keepLast, restoreTargetAfter, sizedTarget } from "../foundry/render.js";

const texture = (over = {}) => ({ width: 10, height: 10, resolution: 1, destroyed: false, baseTexture: { destroyed: false, type: 1 }, resize: vi.fn(), destroy: vi.fn(), ...over });
const box = (...names) => {
  const self = { children: [], removeChild(c) { self.children.splice(self.children.indexOf(c), 1); c.parent = null; }, addChildAt(c, i) { self.children.splice(i, 0, c); c.parent = self; } };
  self.children = names.map(name => ({ name, parent: self }));
  return self;
};
const names = b => b.children.map(c => c.name).join("");

beforeEach(() => { globalThis.PIXI = { RenderTexture: { create: vi.fn(options => ({ made: options })) } }; });
afterEach(() => { delete globalThis.PIXI; vi.restoreAllMocks(); });

test("numberOr falls back on a blank and on words, and keeps 0", () => {
  expect([numberOr("", 5), numberOr(null, 5), numberOr("Auto", 5), numberOr("0", 5), numberOr(-2, 5)]).toEqual([5, 5, 5, 0, -2]);
  expect([clamp(9, 0, 4), clamp(-9, 0, 4), clamp01(1.5)]).toEqual([4, 0, 1]);
});

test("rects that only touch do not meet", () => {
  expect([intersectRect([0, 0, 4, 4], [2, 1, 4, 4]), intersectRect([0, 0, 4, 4], [4, 0, 4, 4])]).toEqual([[2, 1, 2, 3], null]);
});

test("deepFreeze reaches nested values", () => {
  expect(Object.isFrozen(deepFreeze({ a: { b: [1] } }).a.b)).toBe(true);
});

test("two modules' reports stay apart, and a repeat is counted and logged once", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const a = createReport("a"), b = createReport("b");
  a.errorOnce("k", "broke", new Error("x")); a.errorOnce("k", "broke", new Error("y"));
  a.reportError("again", 1); a.reportError("again", 1);
  expect(log.mock.calls.map(([line]) => line)).toEqual(["a | broke", "a | again", "a | again"]);
  expect([a.failures().map(f => [f.key, f.count]), b.failures()]).toEqual([[["k", 2], ["again", 2]], []]);
});

test("a render target is resized in place, and replaced when its type differs", () => {
  const rt = texture();
  expect(sizedTarget(rt, 20, 10)).toBe(rt);
  expect(rt.resize).toHaveBeenCalledWith(20, 10);
  expect(sizedTarget(rt, 20, 10, { type: 2, scaleMode: 0 })).toEqual({ made: { width: 20, height: 10, resolution: 1, type: 2, scaleMode: 0 } });
  expect(rt.destroy).toHaveBeenCalledWith(true);
});

test("dropTarget still frees a texture whose base is gone, and leaves a destroyed one alone", () => {
  const baseless = texture({ baseTexture: { destroyed: true } }), gone = texture({ destroyed: true });
  expect([dropTarget(baseless), dropTarget(gone), dropTarget(null)]).toEqual([null, null, null]);
  expect([baseless.destroy.mock.calls.length, gone.destroy.mock.calls.length]).toEqual([1, 0]);
});

test("the target bound before a draw comes back after a throw, or the screen when it was destroyed", () => {
  const was = texture(), bind = vi.fn(), frame = { clone: () => "frame" };
  const renderer = { renderTexture: { current: was, sourceFrame: frame, destinationFrame: frame, bind } };
  expect(() => restoreTargetAfter(renderer, () => { throw new Error("draw"); })).toThrow("draw");
  restoreTargetAfter(renderer, () => { was.destroyed = true; });
  expect(bind.mock.calls).toEqual([[was, "frame", "frame"], [null]]);
});

test("a child is moved to its place once, and a missing sibling throws", () => {
  const b = box("a", "b", "c", "d"), [a, , c, d] = b.children;
  expect([keepLast(b, a), names(b), keepLast(b, a)]).toEqual([true, "bcda", false]);
  expect([keepFirst(b, c), names(b), keepBefore(b, a, c), names(b), keepBefore(b, a, c)]).toEqual([true, "cbda", true, "acbd", false]);
  expect([keepAfter(b, d, a), names(b), keepAfter(b, d, a)]).toEqual([true, "adcb", false]);
  expect(() => keepAfter(b, a, { name: "x" })).toThrow("not in the container");
});
