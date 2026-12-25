import { deletePath, expand, flatten, getPath, isPlain, setPath } from "../lib/paths.js";

/** @import { Store } from "./session" */
/** @typedef {{ remove(): unknown, replace(value: unknown): unknown }} Operators */
/** Values by field name. `undefined` is a value the document does not hold, which null is not. @typedef {Map<string, unknown>} Values */

/** @param {unknown} value */
const copy = value => (value && typeof value === "object" ? structuredClone(value) : value);

/** The document's saved values by field name: each at its own path, or through its store. */
export class Source {
  /** @type {Map<string, Store>} */
  #stores = new Map();
  /** @type {Tree} */
  #opening;
  /** The opening values of names with a store. @type {Values} */
  #openingOfStores = new Map();

  /** @typedef {Record<string, any>} Tree */
  /** @param {any} document @param {Operators} operators */
  constructor(document, operators) {
    this.document = document;
    this.operators = operators;
    this.#opening = structuredClone(this.#tree);
  }

  /** @returns {Tree} */
  get #tree() { return this.document._source; }

  /** @param {string} name @param {Store} store */
  keepIn(name, store) {
    this.#stores.set(name, store);
    this.#openingOfStores.set(name, copy(store.read(this.document, name)));
  }
  /** @param {string} name */
  storeOf(name) { return this.#stores.get(name); }

  /** @param {string} name @returns {unknown} */
  read(name) {
    const store = this.#stores.get(name);
    return store ? store.read(this.document, name) : getPath(this.#tree, name);
  }

  /** @param {string} name @returns {unknown} */
  opening(name) { return this.#stores.has(name) ? this.#openingOfStores.get(name) : getPath(this.#opening, name); }

  /** @param {string} name @param {unknown} value */
  setOpening(name, value) {
    if (this.#stores.has(name)) this.#openingOfStores.set(name, copy(value));
    else this.setOpeningAt(name, value);
  }
  /** @param {string} path @param {unknown} value */
  setOpeningAt(path, value) {
    if (value === undefined) deletePath(this.#opening, path);
    else setPath(this.#opening, path, copy(value));
  }
  /** @param {string} path */
  readAt(path) { return getPath(this.#tree, path); }

  /** Every opening value becomes the document's present one. */
  reopen() {
    this.#opening = structuredClone(this.#tree);
    for (const [name, store] of this.#stores) this.#openingOfStores.set(name, copy(store.read(this.document, name)));
  }

  /** What an emptied text field stands for: "" where Foundry's field takes a blank, else null. @param {string} name */
  blankOf(name) {
    if (name.startsWith("flags.")) return null;
    return this.document.schema?.getField?.(name)?.blank ? "" : null;
  }

  /** Changes the document on this client alone. Throws on a value that Foundry refuses. @param {Values} values */
  preview(values) { this.document.updateSource(expand(this.changesFor(values))); }

  /**
   * Foundry tells an update's listeners what differed from the document, which a preview has already changed. So the
   * preview goes back in the moment that Foundry applies the answer. Returns a function that stops waiting for it.
   * @param {(options: any) => boolean} isAwaited @param {() => void} takeBack
   */
  beforeLanding(isAwaited, takeBack) {
    const { document } = this, { updateSource } = document, isOwn = Object.hasOwn(document, "updateSource");
    const stop = () => { if (isOwn) document.updateSource = updateSource; else delete document.updateSource; };
    document.updateSource = (/** @type {any} */ changes, /** @type {any} */ options) => {
      if (isAwaited(options)) { stop(); takeBack(); }
      return updateSource.call(document, changes, options);
    };
    return stop;
  }

  /** One update that gives the names these values. @param {Values} values @returns {Tree} */
  changesFor(values) {
    /** @type {Tree} */
    const changes = {}, stored = new Map(), absent = [];
    for (const [name, value] of values) {
      const store = this.#stores.get(name);
      if (store) stored.set(store, { ...stored.get(store), [name]: value ?? null });
      else if (value === undefined) absent.push(name);
      else changes[name] = isPlain(value) ? this.operators.replace(value) : value;
    }
    Object.assign(changes, this.#removals(absent));
    for (const [store, named] of stored) Object.assign(changes, flatten(store.toUpdate(named, this.document)));
    return changes;
  }

  /**
   * Takes values out again, with the parents that came with them: a wall whose `animation` was null gets null back, and
   * a module's flags that were absent leave no empty object behind.
   * @param {string[]} names
   */
  #removals(names) {
    /** @type {Tree} */
    const out = {}, left = names.length ? structuredClone(this.#tree) : {};
    for (const name of names) deletePath(left, name);
    for (const name of names) {
      if (Object.keys(out).some(path => name.startsWith(`${path}.`))) continue;
      const nulled = parentsOf(name).find(path => getPath(this.#opening, path) === null);
      if (nulled) { out[nulled] = null; continue; }
      let path = name;
      for (const parent of parentsOf(name).reverse()) {
        const now = getPath(left, parent);
        if (!parent.includes(".") || getPath(this.#opening, parent) !== undefined || !isPlain(now) || Object.keys(now).length) break;
        path = parent;
        deletePath(left, path);
      }
      out[path] = this.operators.remove();
    }
    return out;
  }
}

/** "a.b.c" → "a", "a.b" @param {string} path */
const parentsOf = path => path.split(".").slice(0, -1).map((_, i, keys) => keys.slice(0, i + 1).join("."));
