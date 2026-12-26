import { same } from "../lib/paths.js";
import { savedOf } from "./edits.js";

/** @import { Edits, Entry } from "./edits.js" */
/** @import { Source } from "./source.js" */

/** @type {typeof import("./session").SESSION_OPTION} */
export const SESSION_OPTION = "panelSession";

/** What Foundry answered to a write. @typedef {{ result?: unknown, error?: unknown }} Answer */

/**
 * @typedef {object} SavingHooks
 * @property {() => boolean} isOpen
 * @property {() => boolean} writable false once the document is gone
 * @property {(name: string, entry: Entry) => void} landed
 * @property {(name: string, entry: Entry) => void} refused
 * @property {(error: unknown) => void} failed
 * @property {(message: string, error: unknown) => void} report
 */

/** Sends a window's committed edits to the document, one write at a time, and shows its previews on this client. */
export class Saving {
  /** @type {ReturnType<typeof setTimeout> | undefined} */ #timer;
  /** @type {Promise<void> | null} */ #running = null;
  #id; #document; #source; #edits; #hooks;

  /** @param {{ id: string, document: any, source: Source, edits: Edits, hooks: SavingHooks }} given */
  constructor({ id, document, source, edits, hooks }) {
    this.#id = id;
    this.#document = document;
    this.#source = source;
    this.#edits = edits;
    this.#hooks = hooks;
  }

  /** The write in flight. */
  get running() { return this.#running; }

  /** @param {string} name @param {Entry} entry */
  queue(name, entry) {
    this.#edits.pending.set(name, entry);
    // A task, where a microtask would run between two listeners of one event and split their changes.
    this.#timer ??= setTimeout(() => { this.flush(); }, 0);
  }
  #stopTimer() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  async flush() {
    this.#stopTimer();
    do await (this.#running ??= this.#writeAll().finally(() => { this.#running = null; }));
    while (this.#hasMore());
  }
  #hasMore() { return this.#edits.pending.size > 0 && this.#hooks.isOpen(); }

  async #writeAll() {
    while (this.#hasMore()) {
      this.#edits.sending = this.#edits.pending;
      this.#edits.pending = new Map();
      await this.#write(this.#edits.sending);
    }
  }

  /** @param {Map<string, Entry>} entries */
  async #write(entries) {
    const values = new Map([...entries].map(([name, { value }]) => [name, value])), hasPreview = [...entries.values()].some(entry => entry.previewed);
    const stop = hasPreview ? this.#source.beforeLanding(options => options?.[SESSION_OPTION] === this.#id, () => this.putBack(savedOf(entries))) : null;
    /** @type {Answer} */
    let answer;
    try { answer = { result: await this.update(values, hasPreview ? { diff: false } : {}) }; }
    catch (thrown) { answer = { error: thrown ?? new Error("the save failed") }; }
    finally { stop?.(); }
    this.#edits.sending = new Map();
    this.#answered(entries, answer);
  }

  /** @param {Map<string, Entry>} entries @param {Answer} answer */
  #answered(entries, answer) {
    /** @type {[string, Entry][]} */
    const refused = [];
    for (const [name, entry] of entries) {
      if (this.#isRefused(name, entry, answer)) refused.push([name, entry]); else this.#hooks.landed(name, entry);
    }
    for (const [name, entry] of refused) this.#hooks.refused(name, entry);
    if (answer.error) this.#hooks.failed(answer.error);
  }

  /** Foundry tells the user of a value it refuses by itself, and then answers with no document. @param {string} name @param {Entry} entry @param {Answer} answer */
  #isRefused(name, entry, { result, error }) {
    if (entry.landed) return false;
    if (error) return true;
    return !result && (entry.previewed || !same(this.#source.read(name), entry.value));
  }

  /** @param {Map<string, unknown>} values @param {object} [options] */
  async update(values, options = {}) {
    if (!this.#hooks.writable()) return undefined;
    return this.#document.update(this.#source.changesFor(values), { render: false, [SESSION_OPTION]: this.#id, ...options });
  }

  /* ---------- previews, on this client alone ---------- */

  /** Answers false for a value that Foundry refuses: half-typed, it waits until it is whole. @param {string} name @param {unknown} value */
  preview(name, value) {
    const saved = this.#edits.savedValue(name);
    try { this.#source.preview(new Map([[name, value]])); }
    catch { return false; }
    this.#edits.drags.set(name, { value, saved });
    return true;
  }
  /** @param {Map<string, unknown>} saved */
  putBack(saved) {
    if (!saved.size) return;
    try { this.#source.preview(saved); }
    catch (error) { this.#hooks.report("a preview could not be taken back", error); }
  }
  /** Puts back on this client what was previewed and never sent. */
  dropUnsent() {
    this.#stopTimer();
    this.putBack(this.#edits.dropUnsent());
  }
}
