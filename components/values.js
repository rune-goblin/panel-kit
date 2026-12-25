import { blank, isNum } from "../lib/numbers.js";
import { optionValue } from "../lib/choices.js";
import { EDITS, fire } from "./events.js";
import { sliderPlace } from "./resting.js";
import { isHex } from "./text.js";

const NUMBER_TYPES = ["number", "range"];
const textIn = v => { const t = String(v ?? "").trim(); return t === "" ? null : t; };
const numberIn = v => (isNum(v) ? Number(v) : null);
const isMultiple = el => el.tagName === "SELECT" && el.multiple;
const isNumeric = el => NUMBER_TYPES.includes(el.type) || el.tagName === "RANGE-PICKER";

function kindOf(el) {
  if (el.type === "checkbox") return "boolean";
  if (el.tagName === "SELECT") return "choice";
  return isNumeric(el) ? "number" : "text";
}

/** Foundry's pickers copy a value to their own inputs only when the user changes it. */
const PICKERS = {
  "RANGE-PICKER"(el, text) { for (const input of el.querySelectorAll("input")) input.value = text; },
  "COLOR-PICKER"(el, text) {
    const box = el.querySelector('input[type="text"]'), swatch = el.querySelector('input[type="color"]');
    if (box) box.value = text;
    const shown = text || box?.placeholder;
    if (swatch && isHex(shown)) swatch.value = shown;
  }
};

function showChoices(select, values) {
  const chosen = new Set([values ?? []].flat().map(String));
  for (const option of select.options) option.selected = chosen.has(option.value);
}

function showText(el, v) {
  const text = blank(v) ? "" : String(v);
  try { el.value = el.tagName === "SELECT" ? optionValue(el, text) : text; } catch { /* read-only element */ }
  PICKERS[el.tagName]?.(el, text);
}

export function createValues({ P, c, weightedOf, syncDial }) {
  /**
   * A field's value for saving, typed: checkbox → true / false; a multiple
   * select → its values; select → its value (empty: null); text, a
   * <file-picker>, a colour, a textarea or a [data-<p>-text] field → its text
   * (empty: null); number, range, range-picker → a number (empty: null); a
   * hidden field → a number when it reads as one, else its text (empty: null).
   * A scaled slider (ui.range's scale) already keeps the unscaled value.
   */
  function fieldValue(el) {
    if (!el) return undefined;
    if (el.type === "checkbox") return !!el.checked;
    if (isMultiple(el)) return [...el.selectedOptions].map(option => option.value);
    const { value } = el;
    if (Array.isArray(value) || value instanceof Set) return [...value];
    if (el.tagName === "SELECT") return value === "" ? null : value;
    return el.matches?.(`[data-${P}-text]`) ? textIn(value) : numberOrText(el, value);
  }
  function numberOrText(el, value) {
    if (isNumeric(el)) return numberIn(value);
    return (el.type === "hidden" ? numberIn(value) : null) ?? textIn(value);
  }

  /** Moves a slider to its box's value; while that is blank, to the row's `rest` or a numeric placeholder, else it stays. */
  function syncSlider(slider, box) {
    slider.value = sliderPlace({ value: box.value, rest: slider.dataset[`${P}Rest`], placeholder: box.placeholder }) ?? slider.value;
  }
  function syncSwatch(swatch, text) {
    const colour = text.value || text.placeholder;
    if (isHex(colour)) swatch.value = colour;
  }

  /** Shows a value in a field, its slider and swatch with it, and tells nobody. */
  function showValue(el, v) {
    if (el.type === "checkbox") el.checked = !!v;
    else if (isMultiple(el)) showChoices(el, v);
    else showText(el, v);
    weightedOf(el)?.refresh();
    const slider = el.closest(`.${c("slide")}`)?.querySelector(`.${c("slider")}`);
    if (slider) syncSlider(slider, el);
    syncDial(el);
    if (el.nextElementSibling?.matches(`.${c("swatch")}`)) syncSwatch(el.nextElementSibling, el);
  }
  /** Sets a field as if typed: showValue, then its input and change events. */
  function setFieldValue(el, v) {
    showValue(el, v);
    for (const type of EDITS) fire(el, type);
  }

  /** What a field stands for: its value, or while it is blank the default it shows. */
  function valueInForce(el) {
    const v = fieldValue(el);
    if (v !== null) return v;
    const dflt = el?.dataset?.[`${P}Default`] ?? el?.placeholder;
    if (blank(dflt)) return null;
    return isNum(dflt) ? Number(dflt) : dflt;
  }

  return { fieldValue, showValue, setFieldValue, syncSlider, syncSwatch, kindOf, valueInForce };
}
