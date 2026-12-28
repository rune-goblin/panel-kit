import { isNum, roundTo, withinLimits } from "../lib/numbers.js";
import { EDITS, fireUsers, isFoundrysMove } from "./events.js";
import { once } from "./once.js";
import { sliderPlace } from "./resting.js";
import { attrsOf, unitRoom, wordDefault, words } from "./text.js";

const SNAP = 15, FINE = 0.1;
const HUB_PX = 3;   // this near the middle a pointer has no direction

/** The angle inside the range that points the same way, when there is one. */
const inTurn = (v, { min = -180, max = 180 }) => [v, v - 360, v + 360].find(a => a >= min && a <= max) ?? withinLimits(v, { min, max });

/** An angle as an arm on a circle, beside its number box (ui.dial). */
export function createDial({ P, c }) {
  const optionOf = (dial, key) => (isNum(dial.dataset[`${P}${key}`]) ? Number(dial.dataset[`${P}${key}`]) : undefined);
  const boxOf = dial => dial.closest(`.${c("turn")}`)?.querySelector(`.${c("turn-num")}`);

  function dialMarkup(name, value, { min = -180, max = 180, step = 1, unit = "°", placeholder, zero = 0 } = {}) {
    const data = { [`data-${P}-min`]: min, [`data-${P}-max`]: max, [`data-${P}-step`]: step };
    const at = Number(sliderPlace({ value, placeholder }) ?? 0);
    return `<div${attrsOf({ class: c("turn"), style: unitRoom(P, unit) })}>
      <span${attrsOf({ class: c("dial"), "aria-hidden": "true", ...data, [`data-${P}-zero`]: zero, style: `--${P}-arm: ${at + zero}deg` })}><i class="${c("arm")}"></i></span>
      <input type="number"${attrsOf({ class: c("turn-num"), name, value: value ?? "", step: "any", ...data, placeholder, ...wordDefault(P, placeholder) })}>
      <span class="${c("unit")}">${words(unit)}</span>
    </div>`;
  }

  /** Points the arm at the box's number, or at its default while it is blank. */
  function syncDial(box) {
    const dial = box.closest(`.${c("turn")}`)?.querySelector(`.${c("dial")}`);
    if (dial) dial.style.setProperty(`--${P}-arm`, `${Number(sliderPlace({ value: box.value, placeholder: box.placeholder }) ?? 0) + (optionOf(dial, "Zero") ?? 0)}deg`);
  }

  function wireDials(root) {
    if (!once(root, `_${P}Dials`)) return;
    for (const type of EDITS) root.addEventListener(type, ({ target }) => { if (target.classList?.contains(c("turn-num"))) syncDial(target); }, true);
    root.addEventListener("pointerdown", ev => {
      const dial = ev.target.closest(`.${c("dial")}`), box = dial && boxOf(dial);
      if (box && ev.button === 0 && !box.disabled && !box.readOnly) turn(ev, dial, box);
    });
  }

  /** The arm follows the pointer round the dial's middle. Shift snaps to 15°, Alt turns by tenths. */
  function turn(start, dial, box) {
    const page = dial.ownerDocument, done = new AbortController(), before = box.value;
    const { left, top, width, height } = dial.getBoundingClientRect(), x = left + width / 2, y = top + height / 2;
    const range = { min: optionOf(dial, "Min"), max: optionOf(dial, "Max") }, step = optionOf(dial, "Step") ?? 1;
    const point = ev => {
      const dx = ev.clientX - x, dy = ev.clientY - y;
      if (Math.hypot(dx, dy) < HUB_PX) return;
      const angle = Math.atan2(dx, -dy) * 180 / Math.PI - (optionOf(dial, "Zero") ?? 0);
      const v = String(inTurn(roundTo(angle, ev.shiftKey ? SNAP : ev.altKey ? FINE : step), range));
      if (v === box.value) return;
      box.value = v;
      fireUsers(box, "input");
    };
    const end = () => {
      done.abort();
      if (box.value !== before) fireUsers(box, "change");
    };
    const listen = { signal: done.signal, capture: true };
    page.addEventListener("pointermove", ev => {
      if (isFoundrysMove(ev)) return;
      if (ev.buttons) point(ev); else end();
    }, listen);
    page.addEventListener("pointerup", end, listen);
    page.addEventListener("pointercancel", end, listen);
    // The row's label and a text selection stay out of it.
    start.preventDefault();
    page.activeElement?.blur?.();
    dial.setPointerCapture?.(start.pointerId);
    point(start);
  }

  return { dialMarkup, syncDial, wireDials };
}
