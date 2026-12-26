import { once } from "./once.js";
import { plainText, titleOf } from "./text.js";
import { followTheme } from "./theme.js";

const CONTROLS = 'input:not([type="hidden"]):not([hidden]), select, textarea';

/** Row labels, tied to their controls and coloured as Foundry's own. */
export function createLabels({ P, c }) {
  let ids = 0;

  /** Ties each row's label to its controls, for a click on the label and for screen readers. */
  function nameControls(section) {
    for (const row of section.querySelectorAll(`.${c("row")}`)) nameRow(row);
    // The (?) sits in the label, whose click would tick the row's box.
    if (once(section, `_${P}Labels`)) section.addEventListener("click", ev => { if (ev.target.closest(`label > .${c("help")}`)) ev.preventDefault(); });
  }
  function nameRow(row) {
    const label = row.querySelector(`:scope > .${c("label")}`), title = titleOf(label);
    const controls = [...row.querySelectorAll(CONTROLS)];
    const main = controls.find(el => el.tabIndex !== -1) ?? controls[0];
    if (!title || !main) return;
    for (const el of controls) nameControl(el, title, el === main);
    main.id ||= `${P}-field-${++ids}`;
    if (label.tagName === "LABEL") label.htmlFor = main.id;
    const hint = plainText(label.querySelector(`.${c("help")}`)?.dataset.tooltip);
    if (hint) main.setAttribute("aria-description", hint);
  }
  /** The label names the row's main control, so only the others and an X / Y box carry a name of their own. */
  function nameControl(el, title, isMain) {
    const before = el.previousElementSibling;
    const axis = before?.matches(`.${c("axis")}`) ? ` ${titleOf(before)}` : "";
    if (isMain && !axis) return;
    if (!el.hasAttribute("aria-label")) el.setAttribute("aria-label", `${title}${axis}`);
  }

  /** Our row labels take the colour of Foundry's own field labels in the same window, whatever the theme says it is. */
  function followLabelColour(section) {
    followTheme(section, `_${P}LabelColour`, el => {
      const core = el.closest(".application")?.querySelector(`.form-group > label:not(.${c("label")})`);
      const colour = core ? getComputedStyle(core).color : "";
      if (colour) el.style.setProperty(`--${P}-label-colour`, colour);
    });
  }

  return { nameControls, followLabelColour };
}
