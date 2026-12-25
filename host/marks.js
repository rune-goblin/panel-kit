import { DIM, HIDE } from "./style.js";

/** @import { Release } from "./host" */
/** @typedef {HTMLElement & { disabled: boolean }} Control */
/** What a mark acts on now: `box` is dimmed or hidden, `controls` are locked, `noteAt` puts a note in its place. @typedef {{ box: HTMLElement, controls: Control[], noteAt(note: HTMLElement): void }} Target */

/** One state that several owners may put on an element. The last of them to let go lifts it. @template {Element} E */
class Holds {
  /** @type {WeakMap<E, Set<object>>} */ #owners = new WeakMap();
  /** @type {WeakMap<object, Set<E>>} */ #held = new WeakMap();

  /** @param {{ put(el: E): void, lift(el: E): void, isTaken?(el: E): boolean }} state isTaken: something else holds it, and keeps it */
  constructor(state) { this.state = state; }

  /** `owner` holds these elements and no others. @param {object} owner @param {readonly E[]} elements */
  set(owner, elements) {
    const now = new Set(elements), kept = new Set();
    for (const el of this.#held.get(owner) ?? []) if (now.has(el)) kept.add(el); else this.#drop(el, owner);
    for (const el of now) if (this.#take(el, owner)) kept.add(el);
    this.#held.set(owner, kept);
  }
  /** @param {E} el @param {object} owner */
  #take(el, owner) {
    const owners = this.#owners.get(el);
    if (!owners && this.state.isTaken?.(el)) return false;
    this.#owners.set(el, (owners ?? new Set()).add(owner));
    this.state.put(el);
    return true;
  }
  /** @param {E} el @param {object} owner */
  #drop(el, owner) {
    const owners = this.#owners.get(el);
    if (!owners?.delete(owner) || owners.size) return;
    this.#owners.delete(el);
    this.state.lift(el);
  }
}

/** @param {string} attribute */
const flagged = attribute => new Holds({ put: el => el.setAttribute(attribute, ""), lift: el => el.removeAttribute(attribute) });

/** The locks, hides and dims of one window's rows and sections, put on again after every redraw. */
export class Marks {
  /** @type {Holds<Control>} */
  #locked = new Holds({ put: el => { el.disabled = true; }, lift: el => { el.disabled = false; }, isTaken: el => el.disabled });
  #hidden = flagged(HIDE);
  #dimmed = flagged(DIM);
  /** @type {Map<string, Mark>} */
  #all = new Map();

  /** @typedef {{ find(): Target | null, lock: Map<string, string>, hide: Map<string, string>, dim: Map<string, string>, note?: HTMLElement }} Mark */

  /**
   * @param {string} key @param {() => Target | null} find
   * @param {"lock" | "hide" | "dim"} state @param {string} reason @param {string} [note] @returns {Release}
   */
  add(key, find, state, reason, note = "") {
    const mark = this.#all.get(key) ?? { find, lock: new Map(), hide: new Map(), dim: new Map() };
    this.#all.set(key, mark);
    mark[state].set(reason, note);
    this.#apply(mark);
    return () => {
      if (mark[state].delete(reason)) this.#apply(mark);
    };
  }

  apply() { for (const mark of this.#all.values()) this.#apply(mark); }

  /** @param {Mark} mark */
  #apply(mark) {
    const target = mark.find(), box = target ? [target.box] : [];
    this.#locked.set(mark, mark.lock.size && target ? target.controls : []);
    this.#hidden.set(mark, mark.hide.size ? box : []);
    this.#dimmed.set(mark, mark.dim.size ? box : []);
    mark.note?.remove();
    const words = [...mark.lock.values(), ...mark.dim.values()].find(Boolean);
    if (!target || !words) return;
    mark.note = Object.assign(target.box.ownerDocument.createElement("p"), { className: "hint", textContent: words });
    target.noteAt(mark.note);
  }
}

const CONTROLS = "input, select, textarea, button, multi-select, multi-checkbox, range-picker, color-picker, file-picker, string-tags, document-tags";

/** @param {HTMLElement} box @returns {Control[]} */
export const controlsIn = box => [...box.querySelectorAll(CONTROLS)].map(el => /** @type {Control} */ (el));

/** A field's own controls: itself, and the nameless ones beside it in its row (a slider, a button). @param {HTMLElement} el @param {HTMLElement | null} row @returns {Control[]} */
export function controlsOf(el, row) {
  const beside = row ? controlsIn(row).filter(control => !control.closest("[name]") && !control.contains(el)) : [];
  return [/** @type {Control} */ (el), ...beside];
}
