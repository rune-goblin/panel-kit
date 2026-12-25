import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { layOut, openCard, pointer } from "./foundry.js";
import { field, kit } from "./panel.js";

beforeEach(() => { document.body.innerHTML = ""; layOut(); });
afterEach(() => vi.restoreAllMocks());

test("a sheet redrawn mid-drag still saves what is set afterwards", () => {
  const card = openCard(kit.preview.define({
    draw: () => ({ inner: { x: 0, y: 0, w: 100, h: 100 }, scale: 1 }),
    handle: { drag: (control, move) => control.set({ x: move.tx }) }
  }));
  card.control.card.draw();
  pointer(card.canvas, "down", 0);
  pointer(card.canvas, "move", 10);
  expect(field(card.sheet.element, "x").value).toBe("10");

  card.draw();
  card.saved.length = 0;
  card.control.set({ x: 5 });

  expect(card.saved).toEqual([["x", "5"]]);
});
