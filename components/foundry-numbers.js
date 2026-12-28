import { blank } from "../lib/numbers.js";
import { createWeighted } from "./weighted.js";
import { createWiring } from "./wiring.js";

const NUMBERS = 'input[type="number"][name], range-picker[name]';

/** On each field once it is dressed: a redraw of one part leaves the others as they were. */
const DONE = "data-panel-number";

// Foundry refuses 0 in a field that must be positive.
const LEAST_POSITIVE = 0.1;
const STEPS_ACROSS = 20;

const numberAt = (control, key) => (blank(control.getAttribute(key)) ? undefined : Number(control.getAttribute(key)));

/** undefined for a control that a module added: it is named for a flag, or for nothing that the document stores. */
const storedField = (doc, control) => doc?.schema?.getField(control.getAttribute("name"));

function rangeOf(picker) {
  const [min, max, step] = ["min", "max", "step"].map(key => numberAt(picker, key));
  return { min, max, ...(step && { step }) };
}

// Foundry's range picker fires `change` whenever its value is set, which would save at every step of a drag.
function plainNumber(picker) {
  const input = Object.assign(picker.ownerDocument.createElement("input"), { type: "number", id: picker.id, disabled: picker.disabled });
  input.setAttribute("name", picker.getAttribute("name"));
  input.setAttribute("value", picker.value ?? "");
  picker.replaceWith(input);
  return input;
}

/** The numbers that Foundry drew in a document's window. P: the class prefix. ranges: { name: options of kit.weighted }, for a number box that should have a slider. */
export function createFoundryNumbers({ P, ranges = {} }) {
  const c = name => `${P}-${name}`;
  const { weighted } = createWeighted({ P, c }), { wireSteps } = createWiring({ P, c });

  function giveSlider(control, range) {
    const input = control.tagName === "RANGE-PICKER" ? plainNumber(control) : control;
    const { box, slider } = weighted(input, range);
    box.disabled = slider.disabled = input.disabled;
    // The row's label points at this id.
    const { id } = input;
    input.removeAttribute("id");
    if (id) box.id = id;
    return input;
  }

  function giveDrag(input, field) {
    const max = numberAt(input, "max"), min = field.positive ? numberAt(input, "min") || LEAST_POSITIVE : numberAt(input, "min");
    const step = numberAt(input, "step") || undefined, isBounded = min !== undefined && max !== undefined;
    // Without a maximum, a step of 0.01 is how finely Foundry stores the number, and too fine to drag by.
    const limits = { Step: isBounded ? step ?? (max - min) / STEPS_ACROSS : Math.max(step ?? 1, 1), Min: min, Max: max };
    for (const [key, v] of Object.entries(limits)) if (v !== undefined) input.dataset[`${P}${key}`] = v;
    input.step = "any";
    wireSteps(input.parentElement);
    return input;
  }

  /**
   * Gives each of them the kit's sideways drag. A range picker becomes a weighted slider and box; a plain number box
   * keeps its place. The document's schema tells Foundry's fields from those that modules add.
   */
  function dress(doc, root) {
    for (const control of root.querySelectorAll(NUMBERS)) {
      const field = storedField(doc, control);
      if (!field || control.hasAttribute(DONE)) continue;
      const range = ranges[control.getAttribute("name")] ?? (control.tagName === "RANGE-PICKER" ? rangeOf(control) : null);
      (range ? giveSlider(control, range) : giveDrag(control, field)).setAttribute(DONE, "");
    }
  }

  return { dress };
}
