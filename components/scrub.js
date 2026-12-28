import { roundTo } from "../lib/numbers.js";
import { isFoundrysMove } from "./events.js";

const START_PX = 3;   // a press that moves less than this is a click
const STEP_PX = 4;
const COARSE = 10, FINE = 0.1;

const speedOf = ev => (ev.shiftKey ? COARSE : ev.altKey ? FINE : 1);
const canDrag = (box, ev) => ev.button === 0 && !box.matches(":disabled") && !box.readOnly && box.ownerDocument.activeElement !== box;

/**
 * Sets a number box by dragging it sideways: right raises, left lowers, one step every 4 px (Shift: ten times as fast,
 * Alt: a tenth). A click types in the box, and while it is being typed in a drag selects its text.
 * - from: the number the drag starts at; step; hold: v => v inside the field's limits
 * - input: v => sets the box as it moves; change: () => the drag is done
 */
export function scrub(ev, box, { from, step, hold, input, change }) {
  if (!canDrag(box, ev)) return;
  const page = box.ownerDocument, done = new AbortController(), startX = ev.clientX;
  let lastX = startX, steps = 0, value = from, dragging = false;

  const move = next => {
    if (isFoundrysMove(next)) return;
    if (!next.buttons) return end();
    if (!dragging && Math.abs(next.clientX - startX) < START_PX) return;
    if (!dragging) begin();
    const speed = speedOf(next), grain = Math.min(speed, 1);
    steps += (next.clientX - lastX) / STEP_PX * speed;
    lastX = next.clientX;
    const wanted = roundTo(from + roundTo(steps, grain) * step, 1e-9), held = hold(wanted);
    // Turning back at a limit moves the number at once.
    if (held !== wanted) steps = (held - from) / step;
    if (held === value) return;
    value = held;
    input(value);
  };
  const begin = () => {
    dragging = true;
    page.activeElement?.blur?.();
    box.setPointerCapture?.(ev.pointerId);
  };
  const end = () => {
    done.abort();
    if (dragging) { if (value !== from) change(); return; }
    box.focus();
    box.select();
  };

  const listen = { signal: done.signal, capture: true };
  // Focus would start a text selection; a click gives it on release.
  box.addEventListener("mousedown", down => down.preventDefault(), { signal: done.signal });
  page.addEventListener("pointermove", move, listen);
  page.addEventListener("pointerup", end, listen);
  page.addEventListener("pointercancel", end, listen);
}
