import { deletePath, expand, flatten, getPath, same, setPath } from "../lib/paths.js";
import { LiveSession, SESSION_OPTION } from "../session/index.js";

class Remove {}
class Replace { constructor(value) { this.value = value; } }
export const operators = { remove: () => new Remove(), replace: value => new Replace(value) };

/** As much of a Foundry document as a session uses. Another client's write arrives through `remote`. */
export class FakeDocument {
  /** Each update that left this client: { changes, options }. */
  writes = [];
  /** Set to hold updates back until `release`. */
  gate = null;
  refuse = null;
  listeners = new Set();

  constructor(source) {
    this.id = "doc";
    this._source = structuredClone(source);
  }

  /** Answers what differed from the source, which is all that Foundry tells of an update. */
  updateSource(changes) {
    const flat = flatten(expand(changes)), changed = {};
    if (flat.angle === "bad") throw new Error("angle must be a number");
    for (const [path, value] of Object.entries(flat)) {
      const given = value instanceof Replace ? value.value : value, now = getPath(this._source, path);
      if (value instanceof Remove ? now !== undefined : now === undefined || !same(now, given)) changed[path] = value;
      if (value instanceof Remove) deletePath(this._source, path);
      else setPath(this._source, path, structuredClone(given));
    }
    return changed;
  }
  async update(changes, options = {}) {
    this.writes.push({ changes, options });
    if (this.gate) await this.gate.promise; else await null;
    if (this.refuse) throw this.refuse;
    const sent = Object.entries(changes).filter(([path, value]) => options.diff === false || (value instanceof Remove ? getPath(this._source, path) !== undefined : !same(getPath(this._source, path), value) || (getPath(this._source, path) === undefined)));
    if (!sent.length) return undefined;
    this.#arrive(Object.fromEntries(sent), options, "me");
    return this;
  }
  hold() {
    this.gate = Promise.withResolvers();
    return () => { this.gate.resolve(); this.gate = null; };
  }
  /** Another user's write, or with userId "me" one that this client made outside the session. */
  remote(changes, { options = {}, userId = "other" } = {}) { this.#arrive(changes, options, userId); }

  #arrive(changes, options, userId) {
    const changed = this.updateSource(changes, options);
    for (const listener of this.listeners) listener(expand(changed), options, userId);
  }
}

export const moment = () => new Promise(resolve => setTimeout(resolve, 5));

const HTML = `
  <div class="form-group"><input type="number" name="angle"></div>
  <div class="form-group"><input type="text" name="name"></div>
  <div class="form-group"><select name="light"><option value="0">None</option><option value="20">Normal</option></select></div>
  <div class="form-group"><input type="checkbox" name="flags.mod.enabled" checked></div>
  <div class="form-group"><input type="range" name="flags.mod.opacity" min="0" max="1" step="0.1"></div>
  <div class="form-group"><input type="number" name="flags.wall-profile.top"></div>`;

/** An open window on a fake document, with its session, what subscribers heard and what the user was told. */
export function openWindow({ source = {}, live = true, schemas = [], stores = {}, html = HTML, document: given } = {}) {
  const doc = given ?? new FakeDocument({ angle: 10, name: "", light: 20, flags: {}, ...source });
  const form = Object.assign(document.createElement("form"), { id: "window", innerHTML: html });
  document.body.replaceChildren(form);
  const heard = [], told = [];
  const session = new LiveSession({ document: doc, live, userId: "me", operators, tell: (problem, error) => told.push([problem, error.message]), report: (message, error) => { throw new Error(message, { cause: error }); } });
  for (const [id, store] of Object.entries(stores)) session.registerStore(id, store);
  for (const schema of schemas) session.learn(schema);
  for (const el of form.querySelectorAll("[name]")) {
    const value = getPath(doc._source, el.name);
    if (value === undefined) continue;
    if (el.type === "checkbox") el.checked = value; else el.value = value ?? "";
  }
  session.watch(form);
  const listener = (...update) => session.updated(...update);
  doc.listeners.add(listener);
  session.subscribe(changes => heard.push(...changes));
  const field = name => form.querySelector(`[name="${name}"]`);
  const edit = (name, value, type) => {
    const el = field(name);
    if (el.type === "checkbox") el.checked = value; else el.value = value;
    el.dispatchEvent(new Event(type, { bubbles: true }));
  };
  return {
    doc, form, session, heard, told, field,
    drag: (name, value) => edit(name, value, "input"),
    change: (name, value) => edit(name, value, "change"),
    saved: name => getPath(doc._source, name),
    values: () => doc.writes.map(({ changes }) => changes)
  };
}

export const schemaOf = (module, settings) => ({ module, name: key => `flags.${module}.${key}`, text: key => key, settings });
export { SESSION_OPTION };
