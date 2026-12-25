import { fieldsNamed, rowOf } from "../session/fields.js";

const FOCUSABLE = "input, select, textarea, button, [tabindex]";

/** @typedef {{ el: HTMLElement, name: string | null, index: number, text: string | null, start: number | null, end: number | null }} Focus */

/** The field that an element belongs to: its own name, or the name in its row. @param {HTMLElement} el */
function nameNear(el) {
  const named = el.closest("[name]") ?? rowOf(el)?.querySelector("[name]");
  return named?.getAttribute("name") ?? null;
}
/** @param {HTMLElement} root @param {string} name @returns {HTMLElement[]} */
function focusablesNear(root, name) {
  const field = fieldsNamed(root, name)[0], scope = field && (rowOf(field) ?? field);
  if (!scope) return [];
  const all = /** @type {HTMLElement[]} */ ([...scope.querySelectorAll(FOCUSABLE)]);
  return scope.matches(FOCUSABLE) ? [scope, ...all] : all;
}

/** Where the user is in the window, before a redraw takes the field out of the page. @param {HTMLElement} root @returns {Focus | null} */
export function recordFocus(root) {
  const el = /** @type {any} */ (root.ownerDocument.activeElement);
  if (!el || el === root || !root.contains(el)) return null;
  const name = nameNear(el);
  return {
    el, name, index: name === null ? -1 : focusablesNear(root, name).indexOf(el),
    text: typeof el.value === "string" ? el.value : null,
    // null for a number box, which hides its caret; the browser restores that one itself when the element is kept.
    start: el.selectionStart ?? null, end: el.selectionEnd ?? null
  };
}

/** @param {HTMLElement} root @param {Focus | null} focus @param {(name: string) => boolean} isTyping whether the field holds text that is not saved yet */
export function restoreFocus(root, focus, isTyping) {
  if (!focus) return;
  const { name, index, text, start, end } = focus;
  const el = /** @type {any} */ (root.contains(focus.el) ? focus.el : name === null ? null : focusablesNear(root, name)[index]);
  if (!el) return;
  if (text !== null && name !== null && isTyping(name) && el.value !== text) el.value = text;
  el.focus({ preventScroll: true });
  if (start === null || end === null) return;
  // Some input types refuse a selection.
  try { el.setSelectionRange(start, end); } catch { /* the focus alone */ }
}
