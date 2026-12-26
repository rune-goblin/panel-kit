import { fieldOf, fieldsNamed, firesItself, namedFields, putValue, rowOf } from "./fields.js";

/** @import { Phase } from "./session" */
/** @import { Field } from "./fields.js" */

export const WAITING = "data-panel-waiting";

/** @param {Field} el */
const nameOf = el => el.getAttribute("name") ?? "";
/** @param {Field} el */
const isLocked = el => !!(el.disabled || el.readOnly);
/** @param {Element | null | undefined} el */
const isSlider = el => el?.tagName === "INPUT" && /** @type {HTMLInputElement} */ (el).type === "range";

/** An edit by the user. @typedef {{ name: string, el: Field, value: unknown, phase: Phase }} FieldEdit */

/**
 * @typedef {object} FormHooks
 * @property {() => boolean} isOpen
 * @property {(name: string) => boolean} takes whether the session saves the field
 * @property {(name: string, el: Field, target: EventTarget | null) => unknown} valueOf
 * @property {(name: string) => boolean} isTyping
 * @property {(name: string) => void} typed an edit began that no `change` has ended
 * @property {(edit: FieldEdit) => void} edited
 * @property {(focused: EventTarget | null) => void} left
 */

/** The named fields of a window and of its attached panels: what the user does in them, and what they show. */
export class Form {
  /** @type {HTMLElement | null} */ #root = null;
  /** The window's own form first, then each attached panel. @type {Set<HTMLElement>} */ #roots = new Set();
  /** Fields being set from code, whose events are not the user's. @type {Set<Field>} */ #quiet = new Set();
  /** What each hidden input was drawn with. A script that sets one sends no event. @type {WeakMap<Field, unknown>} */ #hidden = new WeakMap();
  /** @type {WeakSet<Event>} */ #seen = new WeakSet();
  #suspended = false;
  /** The row that the user is in as the window is drawn again. @type {HTMLElement | null} */ #leaving = null;
  /** Edits that the browser finished as their row left the page. @type {Map<string, { el: Field, value: unknown }>} */ #cut = new Map();
  /** Fields to show again once the window is back in the page. @type {Set<string>} */ #stale = new Set();
  #ends = new AbortController();
  #hooks;

  /** @param {FormHooks} hooks */
  constructor(hooks) { this.#hooks = hooks; }

  get suspended() { return this.#suspended; }

  /** The window's form, whose element lasts through every redraw. @param {HTMLElement} root */
  watch(root) {
    this.#root = root;
    this.#listen(root, this.#ends.signal);
    this.noteHidden();
  }
  /** @param {HTMLElement} root @param {(name: string) => unknown} valueOf */
  attach(root, valueOf) {
    const watch = new AbortController();
    this.#ends.signal.addEventListener("abort", () => watch.abort(), { signal: watch.signal });
    this.#listen(root, watch.signal);
    for (const el of namedFields(root)) {
      const value = valueOf(nameOf(el));
      if (value !== null) this.#putIn(el, value, ["input", "change"], false);
    }
    return () => { watch.abort(); };
  }
  close() { this.#ends.abort(); }

  /** @param {HTMLElement} root @param {AbortSignal} signal */
  #listen(root, signal) {
    this.#roots.add(root);
    for (const type of /** @type {const} */ (["input", "change"])) root.addEventListener(type, ev => this.#onEdit(ev, type, root), { signal });
    root.addEventListener("focusout", ev => this.#hooks.left(ev.relatedTarget), { signal });
    signal.addEventListener("abort", () => this.#roots.delete(root));
  }

  /* ---------- what the user does ---------- */

  /** @param {Event} event @param {Phase} phase @param {HTMLElement} root */
  #onEdit(event, phase, root) {
    const el = this.#fieldEdited(event, root);
    if (!el) return;
    const name = nameOf(el), value = this.#hooks.valueOf(name, el, event.target);
    if (this.#suspended || phase === "input") this.#hooks.typed(name);
    if (this.#suspended) this.#cut.set(name, { el, value });
    else if (phase === "change" || !isHalfTyped(el)) this.#hooks.edited({ name, el, value, phase });
  }

  /** The field that the user edited, where the session takes the edit. @param {Event} event @param {HTMLElement} root */
  #fieldEdited(event, root) {
    if (!this.#hooks.isOpen() || this.#seen.has(event)) return null;
    this.#seen.add(event);
    const el = fieldOf(event, root);
    return el && this.#hears(el) ? el : null;
  }
  /** @param {Field} el */
  #hears(el) {
    if (this.#quiet.has(el) || isLocked(el)) return false;
    const name = nameOf(el);
    return this.#hooks.takes(name) && (!this.#suspended || this.#isCut(name, el));
  }

  /** A weighted slider's box keeps what is typed in it to itself until it is left. @param {string} name @param {Field} el */
  #isCut(name, el) { return this.#cut.has(name) || (!this.#hooks.isTyping(name) && !!this.#leaving?.contains(el)); }

  /** Whether the user is in the field's row. @param {string} name @param {EventTarget | null} focused where the focus goes, or null for where it is */
  hasFocus(name, focused) {
    return [...this.#roots].some(root => fieldsNamed(root, name).some(el => (rowOf(el) ?? el).contains(/** @type {Node | null} */ (focused) ?? el.ownerDocument.activeElement)));
  }

  /* ---------- what the fields show ---------- */

  /** @param {string} name @param {unknown} value @param {Phase} [phase] @param {{ except?: Field | null, always?: boolean }} [how] */
  show(name, value, phase = "change", { except = null, always = false } = {}) {
    if (!this.#hooks.isOpen()) return;
    if (this.#suspended) this.#stale.add(name);
    const events = phase === "input" ? ["input"] : ["input", "change"];
    for (const root of this.#roots) for (const el of fieldsNamed(root, name)) if (el !== except) this.#putIn(el, value, events, always);
  }
  /** @param {Field} el @param {unknown} value @param {string[]} events @param {boolean} always */
  #putIn(el, value, events, always) {
    this.#quiet.add(el);
    try {
      const changed = putValue(el, value);
      if (this.#hidden.has(el)) this.#hidden.set(el, el.value);
      if (changed ? firesItself(el) : !always) return;
      for (const type of events) el.dispatchEvent(new Event(type, { bubbles: true }));
    } finally { this.#quiet.delete(el); }
  }

  /** Marks the fields whose edits wait, and no others. @param {Iterable<string>} names */
  markWaiting(names) {
    const waiting = [...names];
    for (const root of this.#roots) {
      for (const el of root.querySelectorAll(`[${WAITING}]`)) el.removeAttribute(WAITING);
      for (const el of waiting.flatMap(name => fieldsNamed(root, name))) for (const marked of [el, rowOf(el)]) marked?.setAttribute(WAITING, "");
    }
  }

  /* ---------- a redraw by Foundry ---------- */

  /** While its fields leave the page, their events are the browser's and no edit. */
  suspend() {
    this.#suspended = true;
    const focused = this.#root?.ownerDocument.activeElement;
    this.#leaving = focused && this.#root?.contains(focused) ? rowOf(focused) : null;
  }
  /** Listens again, and hands over what happened meanwhile: the edits cut short, and the fields to show again. */
  resume() {
    const cut = [...this.#cut].map(([name, edit]) => ({ name, ...edit })), stale = [...this.#stale];
    this.#suspended = false;
    this.#leaving = null;
    this.#cut.clear();
    this.#stale.clear();
    return { cut, stale };
  }
  /** Where the focus counts as gone to after a redraw: the browser ends a slider's drag as the slider leaves the page, though it has the focus again. */
  focusAfterRedraw() { return isSlider(this.#root?.ownerDocument.activeElement) ? this.#root : null; }

  /* ---------- names and hidden inputs ---------- */

  /** Every field's name, in the window and its panels. */
  names() { return [...this.#roots].flatMap(root => namedFields(root).map(nameOf)); }
  /** The names that the window's own form would send. */
  enabledNames() { return this.#root ? namedFields(this.#root).filter(el => !el.disabled && !el.matches(":disabled")).map(nameOf) : []; }

  /** Other modules draw theirs in the same render hook, so the note waits until every listener has run. */
  noteHidden() {
    queueMicrotask(() => { for (const el of this.#root ? namedFields(this.#root) : []) if (el.type === "hidden" && !this.#hidden.has(el)) this.#hidden.set(el, el.value); });
  }
  /** @param {string} name */
  setByScript(name) {
    return !!this.#root && fieldsNamed(this.#root, name).some(el => this.#hidden.has(el) && el.value !== this.#hidden.get(el));
  }
}

/** A number box that is empty while the user is in it, or holds a lone sign. @param {Field} el */
function isHalfTyped(el) {
  if (!(el instanceof HTMLInputElement) || el.type !== "number") return false;
  return el.validity?.badInput || (el.value === "" && el.ownerDocument.activeElement === el);
}
