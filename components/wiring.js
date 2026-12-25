import { isNum, roundTo, withinLimits } from "../lib/numbers.js";
import { EDITS, fire, fireUsers, isUsers } from "./events.js";
import { arrowSteps } from "./keys.js";
import { once } from "./once.js";
import { scrub } from "./scrub.js";
import { cssName } from "./text.js";

/** Controls that follow each other: a slider and its box, a linked pair, a colour and its swatch. */
export function createWiring({ P, c, syncSlider, syncSwatch }) {

  /** Slider ↔ number box pairs (ui.range): each follows the other; the box's events carry the change. */
  function linkSliders(root) {
    if (!once(root, `_${P}Sliders`)) return;
    const relay = ev => {
      const wrap = ev.target.closest?.(`.${c("slide")}`);
      const slider = wrap?.querySelector(`.${c("slider")}`), box = wrap?.querySelector(`.${c("slide-num")}`);
      if (!slider || !box) return;
      if (ev.target === box) syncSlider(slider, box);
      if (ev.target !== slider) return;
      box.value = slider.value;
      ev.stopPropagation();
      fire(box, ev.type);
    };
    for (const type of EDITS) root.addEventListener(type, relay, true);
  }

  /**
   * ui.pair's link buttons in root (ui.finish does this): a click toggles it; typing in one box while it's pressed
   * sets the other to the same size, keeping the other's sign, with the same event. Code that sets a field (a preview
   * handle) sets both itself: only the user's own typing, arrow keys and drags are followed.
   */
  function wireLinks(root) {
    for (const button of root.querySelectorAll(`[data-${P}-link]`)) if (once(button, `_${P}Link`)) wireLink(button, root);
  }
  function wireLink(button, root) {
    const scope = button.closest(`.${c("pair")}`) ?? root;
    const boxes = button.dataset[`${P}Link`].split("|").map(name => scope.querySelector(`[name="${cssName(name)}"]`));
    if (!boxes.every(Boolean)) return;
    const pressed = () => button.getAttribute("aria-pressed") === "true";
    button.addEventListener("click", ev => { ev.preventDefault(); button.setAttribute("aria-pressed", String(!pressed())); });
    for (const [from, to] of [boxes, boxes.toReversed()]) {
      for (const type of EDITS) from.addEventListener(type, ev => { if (isUsers(ev) && pressed()) copySize(from, to, type); });
    }
  }
  function copySize(from, to, type) {
    if (!isNum(from.value)) return;
    const sign = Number([to.value, to.placeholder].find(isNum) ?? 1) < 0 ? -1 : 1;
    to.value = String(roundTo(Math.abs(Number(from.value)) * sign, 1e-6));
    fire(to, type);
  }

  /**
   * Number boxes with step "any": the arrow keys and a sideways drag step by data-<p>-step (Shift: ten), a value typed past
   * data-<p>-min / -max is put back inside on change.
   */
  function wireSteps(root) {
    if (!once(root, `_${P}Steps`)) return;
    root.addEventListener("keydown", stepBox);
    root.addEventListener("pointerdown", dragBox);
    root.addEventListener("change", holdBox, true);
  }
  function stepBox(ev) {
    const box = ev.target, steps = arrowSteps(ev);
    if (!steps || !box.matches(STEPPED)) return;
    ev.preventDefault();
    box.value = String(withinLimits(roundTo(startOf(box) + steps * stepOf(box), 1e-9), limitsOf(box)));
    for (const type of EDITS) fireUsers(box, type);
  }
  function dragBox(ev) {
    const box = ev.target;
    if (!box.matches(STEPPED)) return;
    scrub(ev, box, {
      from: startOf(box), step: stepOf(box), hold: v => withinLimits(v, limitsOf(box)),
      input(v) { box.value = String(v); fireUsers(box, "input"); },
      change: () => fireUsers(box, "change")
    });
  }
  const STEPPED = `input[type="number"][data-${P}-step]`;
  const startOf = box => Number([box.value, box.placeholder].find(isNum) ?? 0);
  const stepOf = box => Number(box.dataset[`${P}Step`]) || 1;
  function holdBox({ target: box }) {
    if (box.type !== "number" || !isNum(box.value)) return;
    const v = withinLimits(box.value, limitsOf(box));
    if (v === Number(box.value)) return;
    box.value = String(v);
    fire(box, "input");
  }
  const limitsOf = ({ dataset }) => ({ min: dataset[`${P}Min`], max: dataset[`${P}Max`] });

  /** A colour without Foundry's picker: its text box and its swatch follow each other. */
  function wireSwatches(root) {
    for (const swatch of root.querySelectorAll(`.${c("swatch")}`)) {
      const text = swatch.previousElementSibling;
      if (!text || !once(swatch, `_${P}Swatch`)) continue;
      for (const type of EDITS) {
        swatch.addEventListener(type, ev => { ev.stopPropagation(); text.value = swatch.value; fire(text, type); });
        text.addEventListener(type, () => syncSwatch(swatch, text));
      }
      syncSwatch(swatch, text);
    }
  }

  return { linkSliders, wireLinks, wireSteps, wireSwatches };
}
