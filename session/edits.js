import { same } from "../lib/paths.js";

/** @import { Source } from "./source.js" */
/** A committed value on its way. `saved`: what the document held before a preview wrote over it on this client. @typedef {{ value: unknown, previewed: boolean, saved?: unknown, landed?: boolean }} Entry */

/** @param {unknown} a @param {unknown} b */
const identical = (a, b) => (a === undefined) === (b === undefined) && same(a, b);

/** What the previewed names held before. @param {Map<string, Entry>} entries @returns {Map<string, unknown>} */
export const savedOf = entries => new Map([...entries].filter(([, { previewed }]) => previewed).map(([name, { saved }]) => [name, saved]));

/** Each edit of one window by field name, from the first keystroke to the save, and which value stands for a field. */
export class Edits {
  /** Fields committed in this window. `written`: the value the document took from it. @type {Map<string, { wrote: boolean, written?: unknown }>} */ made = new Map();
  /** Previews on this client's copy of the document that no save has carried yet. @type {Map<string, { value: unknown, saved: unknown }>} */ drags = new Map();
  /** Fields with an `input` and no `change` yet. @type {Set<string>} */ typing = new Set();
  /** @type {Map<string, Entry>} */ pending = new Map();
  /** @type {Map<string, Entry>} */ sending = new Map();
  /** Edits made while held. @type {Map<string, unknown>} */ waiting = new Map();
  /** Edits of a window that is not live. @type {Map<string, unknown>} */ drafts = new Map();
  #source;

  /** @param {Source} source */
  constructor(source) { this.#source = source; }

  /** @param {string} name @returns {unknown} */
  get(name) {
    const entry = this.underway(name);
    if (entry) return entry.value ?? null;
    return (this.drafts.has(name) ? this.drafts.get(name) : this.#source.read(name)) ?? null;
  }
  /** What the fields show: the document's value, or the edit that waits while held. @param {string} name */
  shown(name) { return this.waiting.has(name) ? this.waiting.get(name) : this.get(name); }

  /** @param {string} name @returns {{ value: unknown, saved?: unknown } | undefined} */
  underway(name) { return this.drags.get(name) ?? this.pending.get(name) ?? this.sending.get(name); }

  /** @param {string} [name] */
  edited(name) {
    return [this.made, this.drags, this.waiting, this.drafts].some(names => (name === undefined ? names.size > 0 : names.has(name)));
  }
  /** The user, or a later change of this window, has the field. @param {string} name */
  isBusy(name) { return [this.drags, this.typing, this.pending, this.waiting].some(names => names.has(name)); }

  names() { return [this.made, this.drags, this.pending, this.sending, this.waiting, this.drafts].flatMap(names => [...names.keys()]); }

  /** What the document held before the previews of a name, or holds now without one. @param {string} name */
  savedValue(name) {
    const previewed = this.drags.get(name) ?? [this.pending.get(name), this.sending.get(name)].find(entry => entry?.previewed);
    return previewed ? previewed.saved : this.#source.read(name);
  }
  /** What the document held for a name before the update that just landed. @param {string} name */
  expected(name) {
    const drag = this.drags.get(name), edit = this.made.get(name);
    if (drag) return drag.value;
    return edit?.wrote ? edit.written : this.#source.opening(name);
  }

  /** Turns the preview of a name, if it has one, into an entry to save. @param {string} name @param {unknown} value @returns {Entry} */
  commit(name, value) {
    const drag = this.drags.get(name), queued = this.pending.get(name);
    this.drags.delete(name);
    if (!this.made.has(name)) this.made.set(name, { wrote: false });
    return { value, previewed: !!drag || !!queued?.previewed, saved: (drag ?? queued)?.saved };
  }

  /** Foundry may have cleaned the value, so what counts as written is what the document holds. @param {string} name @param {Entry} entry */
  land(name, entry) {
    const edit = this.made.get(name);
    if (edit) Object.assign(edit, { wrote: true, written: this.#source.read(name) });
    entry.landed = true;
  }

  /** Someone else saved a name: their value is the opening one, and what is on its way here goes on from it. @param {string} name @param {unknown} now */
  overtake(name, now) {
    const entries = [this.pending.get(name), this.sending.get(name)].filter(entry => !!entry);
    this.#source.setOpening(name, now);
    for (const entry of entries) entry.saved = now;
    if (entries.length || this.waiting.has(name)) this.made.set(name, { wrote: false });
    else this.made.delete(name);
  }

  /** @param {readonly string[]} names */
  rebase(names) {
    for (const name of names) {
      const entry = this.underway(name);
      this.#source.setOpening(name, entry ? entry.value : this.#source.read(name));
      this.made.delete(name);
    }
  }

  /** Forgets what was never sent, and answers what the document held under it. @returns {Map<string, unknown>} */
  dropUnsent() {
    const saved = savedOf(this.pending);
    for (const [name, drag] of this.drags) saved.set(name, drag.saved);
    for (const names of [this.drags, this.pending, this.typing]) names.clear();
    return saved;
  }

  /** Opening values of the names that still hold what this window wrote. @returns {Map<string, unknown>} */
  toRestore() {
    const values = new Map();
    for (const [name, { wrote, written }] of this.made) {
      const now = this.#source.read(name), opening = this.#source.opening(name), isOurs = wrote && same(now, written);
      if (isOurs && !identical(now, opening)) values.set(name, opening);
    }
    return values;
  }
}
