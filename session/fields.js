import { optionValue } from "../lib/choices.js";
import { blank, isNum } from "../lib/numbers.js";
import { same } from "../lib/paths.js";

/** @import { Kind } from "../lib/schema" */

/** Foundry's own form elements. Each carries the name and the value, and its inner parts are its own business. */
const COMPOUND = "multi-select, multi-checkbox, range-picker, color-picker, file-picker, string-tags, document-tags";
/** Compound elements whose inner box holds the newer value while it is dragged or typed in. */
const LIVE_INSIDE = ["COLOR-PICKER", "RANGE-PICKER", "FILE-PICKER"];

/** @typedef {HTMLElement & { name: string, value: any, type?: string, checked?: boolean, disabled?: boolean, readOnly?: boolean }} Field */

/** @param {Element} el @param {HTMLElement} root @returns {el is Field} */
function isField(el, root) {
  if (!/^(INPUT|SELECT|TEXTAREA)$|-/.test(el.tagName) || !el.getAttribute("name")) return false;
  if (el instanceof HTMLInputElement && ["submit", "button", "reset", "image"].includes(el.type)) return false;
  // A field that its module gave to another form saves itself.
  if (el.hasAttribute("form") && el.getAttribute("form") !== root.id) return false;
  return !el.parentElement?.closest(COMPOUND);
}

/** @param {HTMLElement} root @returns {Field[]} */
export const namedFields = root => [...root.querySelectorAll("[name]")].filter(el => isField(el, root));

/** @param {HTMLElement} root @param {string} name @returns {Field[]} */
export const fieldsNamed = (root, name) => /** @type {Field[]} */ ([...root.querySelectorAll(`[name="${name.replace(/["\\]/g, "\\$&")}"]`)].filter(el => isField(el, root)));

/** The field an event belongs to. @param {Event} event @param {HTMLElement} root @returns {Field | null} */
export function fieldOf({ target }, root) {
  const el = /** @type {Element | null} */ (target)?.closest?.("[name]"), outer = el?.parentElement?.closest(COMPOUND) ?? el;
  return outer && isField(outer, root) ? outer : null;
}

/** The row that holds a field: Foundry's, or one that any copy of the kit made. @param {Element | null | undefined} el @returns {HTMLElement | null} */
export function rowOf(el) {
  for (let at = el?.parentElement; at; at = at.parentElement) {
    if (at.matches("form, fieldset")) return null;
    if (at.classList.contains("form-group") || [...at.classList].some(name => /^[a-z0-9]+-row$/.test(name))) return at;
  }
  return null;
}

/** @param {Field} el @param {EventTarget | null} [target] */
function rawValue(el, target) {
  if (el.type === "checkbox") return el.hasAttribute("value") && el.dataset.dtype !== "Boolean" ? (el.checked ? el.value : null) : !!el.checked;
  if (el instanceof HTMLSelectElement && el.multiple) return [...el.selectedOptions].map(option => option.value);
  const inner = target !== el && target && LIVE_INSIDE.includes(el.tagName) ? /** @type {any} */ (target).value : undefined;
  return inner ?? el.value;
}

/**
 * A field's value, typed as the document keeps it.
 * @param {Field} el
 * @param {{ kind?: Kind, like?: unknown, empty?: unknown, target?: EventTarget | null }} [as] kind: from the field's setting;
 *   like: the document's present value; empty: what an emptied text stands for; target: the part of `el` being edited
 */
export function fieldValue(el, { kind, like, empty = null, target = null } = {}) {
  const v = rawValue(el, target);
  if (v instanceof Set) return [...v];
  if (typeof v !== "string") return v ?? null;
  const numeric = kind === "number" || (!kind && typeof like === "number") || el.dataset.dtype === "Number" || ["number", "range"].includes(el.type ?? "") || el.tagName === "RANGE-PICKER";
  if (numeric) return isNum(v) ? Number(v) : null;
  if (kind === "boolean" || typeof like === "boolean" || el.dataset.dtype === "Boolean") return v === "true";
  return v === "" ? empty : v;
}

/** What a field shows for a value the document does not hold: what it was drawn with. @param {Field} el */
function drawnValue(el) {
  if (el instanceof HTMLInputElement) return el.type === "checkbox" ? el.defaultChecked : "";
  if (!(el instanceof HTMLSelectElement) || [...el.options].some(option => option.value === "")) return "";
  return ([...el.options].find(option => option.defaultSelected) ?? el.options[0])?.value ?? "";
}

/** Puts a value in a field. Answers false when it showed that value already. @param {Field} el @param {unknown} value */
export function putValue(el, value) {
  const drawn = blank(value) ? drawnValue(el) : value;
  const shown = el instanceof HTMLSelectElement && !el.multiple ? optionValue(el, String(drawn)) : drawn;
  if (el.type === "checkbox") {
    if (el.checked === !!shown) return false;
    el.checked = !!shown;
    return true;
  }
  if (el.type === "radio") {
    const on = el.value === String(shown);
    if (el.checked === on) return false;
    el.checked = on;
    return true;
  }
  if (el instanceof HTMLSelectElement && el.multiple) {
    const chosen = new Set([shown].flat().map(String));
    for (const option of el.options) option.selected = chosen.has(option.value);
    return true;
  }
  // Setting a picker's value rebuilds it and fires its events, even when nothing changes.
  if (same(fieldValue(el, { like: value }), blank(shown) ? null : shown)) return false;
  el.value = el.tagName.includes("-") ? shown : String(shown);
  return true;
}

/** @param {Element} el */
export const firesItself = el => el.tagName.includes("-");
