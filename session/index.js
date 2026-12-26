import { deletePath, expand, flatten, getPath, overlaps, same } from "../lib/paths.js";
import { operators as foundryOperators } from "../foundry/operators.js";
import { fieldOf, fieldsNamed, fieldValue, firesItself, namedFields, putValue, rowOf } from "./fields.js";
import { Source } from "./source.js";

/** @import { Schema, Setting } from "../lib/schema" */
/** @import { Change, Origin, Phase, Session, Store } from "./session" */
/** @import { Field } from "./fields.js" */
/** @import { Operators } from "./source.js" */

/** @type {typeof import("./session").SESSION_OPTION} */
export const SESSION_OPTION = "panelSession";
export const WAITING = "data-panel-waiting";

/** A committed value on its way. `saved`: what the document held before a preview wrote over it on this client. @typedef {{ value: unknown, previewed: boolean, saved?: unknown, landed?: boolean }} Entry */

/** @param {unknown} a @param {unknown} b */
const identical = (a, b) => (a === undefined) === (b === undefined) && same(a, b);
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

/** What the previewed names held before. @param {Map<string, Entry>} entries @returns {Map<string, unknown>} */
const savedOf = entries => new Map([...entries].filter(([, { previewed }]) => previewed).map(([name, { saved }]) => [name, saved]));

/**
 * One open window's live edits. Beyond the contract, the host that made it calls `watch`, `learn`, `leaveOut`,
 * `updated`, `mapMoved`, `isTyping`, `suspend`, `redrawn`, `submit` and `close`.
 * @implements {Session}
 */
export class LiveSession {
  id = newId();
  /** @type {"open" | "closing" | "closed"} */
  state = "open";
  held = false;
  /** @type {Promise<"kept" | "restored">} */
  closed;

  /** @type {Source} */ #source;
  /** @type {HTMLElement | null} */ #root = null;
  /** The window's own form first, then each attached panel. @type {Set<HTMLElement>} */ #roots = new Set();
  /** @type {Map<string, Store>} */ #stores = new Map();
  /** @type {Map<string, Setting<any, any>>} */ #settings = new Map();
  /** @type {Map<string, number>} */ #leftOut = new Map();

  /** Fields committed in this window. `written`: the value the document took from it. @type {Map<string, { wrote: boolean, written?: unknown }>} */ #edits = new Map();
  /** Previews on this client's copy of the document that no save has carried yet. @type {Map<string, { value: unknown, saved: unknown }>} */ #drags = new Map();
  /** Fields with an `input` and no `change` yet. @type {Set<string>} */ #typing = new Set();
  /** @type {Map<string, Entry>} */ #pending = new Map();
  /** @type {Map<string, Entry>} */ #sending = new Map();
  /** Edits made while held. @type {Map<string, unknown>} */ #waiting = new Map();
  /** Edits of a window that is not live. @type {Map<string, unknown>} */ #drafts = new Map();
  /** Values that a drag on the canvas shows. @type {Map<string, unknown>} */ #onMap = new Map();

  /** @type {Set<{ listener: (changes: readonly Change[]) => void, names?: readonly string[] }>} */ #subscribers = new Set();
  /** @type {Change[]} */ #news = [];
  /** @type {ReturnType<typeof setTimeout> | undefined} */ #timer;
  /** @type {Promise<void> | null} */ #running = null;
  /** @type {Promise<"kept" | "restored"> | null} */ #ending = null;
  /** @type {(how: "kept" | "restored") => void} */ #resolveClosed = () => {};
  #acting = 0;
  #kept = false;
  #suspended = false;
  /** The row that the user is in as the window is drawn again. @type {HTMLElement | null} */ #leaving = null;
  /** Edits that the browser finished as their row left the page. @type {Map<string, { el: Field, value: unknown }>} */ #cut = new Map();
  /** Fields to show again once the window is back in the page. @type {Set<string>} */ #stale = new Set();
  /** Fields being set from code, whose events are not the user's. @type {Set<Field>} */ #quiet = new Set();
  /** What each hidden input was drawn with. A script that sets one sends no event. @type {WeakMap<Field, unknown>} */ #hidden = new WeakMap();
  /** @type {WeakSet<Event>} */ #seen = new WeakSet();
  #ends = new AbortController();

  /**
   * @param {object} given
   * @param {any} given.document
   * @param {boolean} given.live
   * @param {string} [given.userId] this user, whose writes during an action are the action's
   * @param {() => boolean} [given.writable] false once the document is gone
   * @param {(problem: "rejected" | "restore", error: unknown) => void} [given.tell]
   * @param {(message: string, error: unknown) => void} [given.report]
   * @param {Operators} [given.operators]
   */
  constructor({ document, live, userId, writable = () => true, tell = () => {}, report = console.error, operators = foundryOperators }) {
    this.document = document;
    this.live = live;
    this.#source = new Source(document, operators);
    this.#given = { userId, writable, tell, report };
    this.closed = new Promise(resolve => { this.#resolveClosed = resolve; });
  }
  #given;

  /* ---------- values ---------- */

  /** @param {string} name @returns {unknown} */
  get(name) {
    for (const values of [this.#drags, this.#pending, this.#sending]) {
      const entry = values.get(name);
      if (entry) return entry.value ?? null;
    }
    return (this.#drafts.has(name) ? this.#drafts.get(name) : this.#source.read(name)) ?? null;
  }
  /** @param {string} name */
  opening(name) { return this.#source.opening(name) ?? null; }
  /** @param {string} [name] */
  edited(name) {
    return [this.#edits, this.#drags, this.#waiting, this.#drafts].some(names => (name === undefined ? names.size > 0 : names.has(name)));
  }

  /** Whether the user is in the middle of an edit there. @param {string} name */
  isTyping(name) { return this.#typing.has(name); }

  /** @param {string} name @param {unknown} value @param {Phase} [phase] */
  set(name, value, phase = "change") {
    const releases = phase === "change" && this.#drags.has(name);
    if (this.state !== "open" || (same(this.#shownValue(name), value) && !releases)) return;
    this.#take(name, value, phase);
    this.#show(name, value, phase, { always: true });
  }
  /** @param {Readonly<Record<string, unknown>>} values @param {Phase} [phase] */
  setMany(values, phase = "change") { for (const [name, value] of Object.entries(values)) this.set(name, value, phase); }

  /** @param {(changes: readonly Change[]) => void} listener @param {readonly string[]} [names] */
  subscribe(listener, names) {
    const subscriber = { listener, names };
    this.#subscribers.add(subscriber);
    return () => { this.#subscribers.delete(subscriber); };
  }

  /* ---------- schemas and stores ---------- */

  /** @param {string} id @param {Store} store */
  registerStore(id, store) {
    if (this.#stores.has(id)) throw new Error(`the session already has a store "${id}"`);
    this.#stores.set(id, store);
  }

  /** Takes a section's settings. Its stores come first. @param {Schema<any>} schema */
  learn(schema) {
    for (const setting of schema.settings) {
      const name = schema.name(setting.key);
      this.#settings.set(name, setting);
      if (!setting.store) continue;
      const store = this.#stores.get(`${schema.module}.${setting.store}`);
      if (!store) throw new Error(`${schema.module} | "${setting.key}" names the store "${setting.store}", which its section does not bring`);
      this.#source.keepIn(name, store);
    }
  }

  /** Fields of a section that another stands in for take no part in saving. @param {readonly string[]} names */
  leaveOut(names) {
    for (const name of names) this.#leftOut.set(name, (this.#leftOut.get(name) ?? 0) + 1);
    return () => {
      for (const name of names) {
        const left = (this.#leftOut.get(name) ?? 1) - 1;
        if (left) this.#leftOut.set(name, left); else this.#leftOut.delete(name);
      }
    };
  }

  /* ---------- fields ---------- */

  /** The window's form, whose element lasts through every redraw. @param {HTMLElement} root */
  watch(root) {
    this.#root = root;
    this.#listen(root, this.#ends.signal);
    this.#noteHidden();
  }

  /** Other modules draw theirs in the same render hook, so the note waits until every listener has run. */
  #noteHidden() {
    queueMicrotask(() => { for (const el of this.#root ? namedFields(this.#root) : []) if (el.type === "hidden" && !this.#hidden.has(el)) this.#hidden.set(el, el.value); });
  }
  /** @param {string} name */
  #setByScript(name) {
    return !!this.#root && fieldsNamed(this.#root, name).some(el => this.#hidden.has(el) && el.value !== this.#hidden.get(el));
  }

  /** @param {HTMLElement} root */
  attach(root) {
    const watch = new AbortController();
    this.#ends.signal.addEventListener("abort", () => watch.abort(), { signal: watch.signal });
    this.#listen(root, watch.signal);
    for (const el of namedFields(root)) {
      const value = this.#shownValue(el.getAttribute("name") ?? "");
      if (value !== null) this.#putIn(el, value, ["input", "change"], false);
    }
    return () => { watch.abort(); };
  }

  /** @param {HTMLElement} root @param {AbortSignal} signal */
  #listen(root, signal) {
    this.#roots.add(root);
    for (const type of /** @type {const} */ (["input", "change"])) root.addEventListener(type, ev => this.#onEdit(ev, type, root), { signal });
    root.addEventListener("focusout", ev => this.#settle(ev.relatedTarget), { signal });
    signal.addEventListener("abort", () => this.#roots.delete(root));
  }

  /** @param {Event} event @param {Phase} phase @param {HTMLElement} root */
  #onEdit(event, phase, root) {
    if (this.state !== "open" || this.#seen.has(event)) return;
    this.#seen.add(event);
    const el = fieldOf(event, root);
    if (!el || this.#quiet.has(el) || el.disabled || el.readOnly) return;
    const name = el.getAttribute("name") ?? "";
    if (this.#leftOut.has(name) || (this.#suspended && !this.#isCut(name, el))) return;
    const like = this.get(name) ?? this.opening(name);
    const value = fieldValue(el, { kind: this.#settings.get(name)?.stored.kind, like, empty: this.#source.blankOf(name), target: event.target });
    if (this.#suspended) {
      this.#typing.add(name);
      this.#cut.set(name, { el, value });
      return;
    }
    if (phase === "input") {
      this.#typing.add(name);
      if (el instanceof HTMLInputElement && isHalfTyped(el)) return;
    }
    this.#take(name, value, phase);
    this.#show(name, value, phase, { except: el });
  }

  /** A weighted slider's box keeps what is typed in it to itself until it is left. @param {string} name @param {Field} el */
  #isCut(name, el) { return this.#cut.has(name) || (!this.#typing.has(name) && !!this.#leaving?.contains(el)); }

  /**
   * A field left with no `change` event, because its text or slider came back to where it was, or because a redraw
   * replaced it: its preview is dropped or saved, so the field hears outside changes again.
   */
  #settle(/** @type {EventTarget | null} */ focused = null) {
    if (this.#suspended || this.state !== "open") return;
    for (const name of [...this.#typing]) {
      if (this.#hasFocus(name, focused)) continue;
      this.#typing.delete(name);
      const drag = this.#drags.get(name);
      if (!drag) { this.#showSaved(name); continue; }
      if (same(drag.value, drag.saved)) this.#drags.delete(name);
      else this.#take(name, drag.value, "change");
    }
  }
  /** @param {string} name @param {EventTarget | null} focused */
  #hasFocus(name, focused) {
    return [...this.#roots].some(root => fieldsNamed(root, name).some(el => (rowOf(el) ?? el).contains(/** @type {Node | null} */ (focused) ?? el.ownerDocument.activeElement)));
  }
  /** @param {string} name */
  #showSaved(name) { this.#show(name, this.#shownValue(name)); }

  /** What the fields show: the document's value, or the edit that waits while held. @param {string} name */
  #shownValue(name) { return this.#waiting.has(name) ? this.#waiting.get(name) : this.get(name); }

  /** @param {string} name @param {unknown} value @param {Phase} [phase] @param {{ except?: Field | null, always?: boolean }} [how] */
  #show(name, value, phase = "change", { except = null, always = false } = {}) {
    if (this.state !== "open") return;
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

  #markWaiting() {
    for (const root of this.#roots) {
      for (const el of root.querySelectorAll(`[${WAITING}]`)) el.removeAttribute(WAITING);
      for (const name of this.#waiting.keys()) for (const el of fieldsNamed(root, name)) for (const marked of [el, rowOf(el)]) marked?.setAttribute(WAITING, "");
    }
  }

  /* ---------- preview and commit ---------- */

  /** @param {string} name @param {unknown} value @param {Phase} phase */
  #take(name, value, phase) {
    if (phase === "change") this.#typing.delete(name);
    if (!this.live) return this.#draft(name, value, phase);
    if (this.held) {
      this.#waiting.set(name, value);
      return this.#markWaiting();
    }
    if (phase === "input") this.#preview(name, value); else this.#commit(name, value);
  }

  /** @param {string} name @param {unknown} value @param {Phase} phase */
  #draft(name, value, phase) {
    const previous = this.get(name);
    if (same(previous, value)) return;
    this.#drafts.set(name, value);
    this.#tell({ name, value, previous, phase, origin: "user" });
  }

  /** @param {string} name @param {unknown} value */
  #preview(name, value) {
    const previous = this.get(name);
    if (same(previous, value)) return;
    const unsaved = this.#drags.get(name) ?? [this.#pending.get(name), this.#sending.get(name)].find(entry => entry?.previewed);
    const saved = unsaved ? unsaved.saved : this.#source.read(name);
    // A half-typed value that Foundry refuses waits until it is whole.
    try { this.#source.preview(new Map([[name, value]])); }
    catch { return; }
    this.#drags.set(name, { value, saved });
    this.#tell({ name, value, previous, phase: "input", origin: "user" });
  }

  /** @param {string} name @param {unknown} value */
  #commit(name, value) {
    const drag = this.#drags.get(name), previous = drag ? drag.saved : this.get(name);
    if (!drag && same(previous, value)) return;
    this.#drags.delete(name);
    this.#kept = false;
    if (!this.#edits.has(name)) this.#edits.set(name, { wrote: false });
    const before = drag ?? this.#pending.get(name);
    this.#queue(name, { value, previewed: !!drag || !!this.#pending.get(name)?.previewed, saved: before?.saved });
    this.#tell({ name, value, previous: previous ?? null, phase: "change", origin: "user" });
  }

  /** @param {string} name @param {Entry} entry */
  #queue(name, entry) {
    this.#pending.set(name, entry);
    // A task, where a microtask would run between two listeners of one event and split their changes.
    this.#timer ??= setTimeout(() => { this.flush(); }, 0);
  }

  /** Puts back on this client what was previewed and never sent. */
  #dropUnsent() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    /** @type {Map<string, unknown>} */
    const saved = savedOf(this.#pending);
    for (const [name, drag] of this.#drags) saved.set(name, drag.saved);
    this.#drags.clear();
    this.#pending.clear();
    this.#typing.clear();
    this.#putBack(saved);
  }
  /** @param {Map<string, unknown>} saved */
  #putBack(saved) {
    if (!saved.size) return;
    try { this.#source.preview(saved); }
    catch (error) { this.#given.report("a preview could not be taken back", error); }
  }

  /* ---------- writes, one at a time ---------- */

  async flush() {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    do await (this.#running ??= this.#writeAll().finally(() => { this.#running = null; }));
    while (this.#pending.size && this.state === "open");
  }

  async #writeAll() {
    while (this.#pending.size && this.state === "open") {
      this.#sending = this.#pending;
      this.#pending = new Map();
      await this.#write(this.#sending);
    }
  }

  /** @param {Map<string, Entry>} entries */
  async #write(entries) {
    const previewed = [...entries.values()].some(entry => entry.previewed);
    const values = new Map([...entries].map(([name, { value }]) => [name, value]));
    const stop = previewed ? this.#source.beforeLanding(options => options?.[SESSION_OPTION] === this.id, () => this.#putBack(savedOf(entries))) : null;
    let result, error;
    try { result = await this.#update(values, previewed ? { diff: false } : {}); }
    catch (thrown) { error = thrown ?? new Error("the save failed"); }
    finally { stop?.(); }
    this.#sending = new Map();
    /** @type {[string, Entry][]} */
    const refused = [];
    for (const [name, entry] of entries) {
      // Foundry tells the user of a value it refuses by itself, and then answers with no document.
      const lost = error || (!result && !entry.landed && (entry.previewed || !same(this.#source.read(name), entry.value)));
      if (lost && !entry.landed) refused.push([name, entry]); else this.#landed(name, entry);
    }
    if (refused.length) this.#refuse(refused);
    if (error) this.#given.tell("rejected", error);
  }

  /** @param {Map<string, unknown>} values @param {object} [options] */
  async #update(values, options = {}) {
    if (!this.#given.writable()) return undefined;
    return this.document.update(this.#source.changesFor(values), { render: false, [SESSION_OPTION]: this.id, ...options });
  }

  /** @param {string} name @param {Entry} entry */
  #landed(name, entry) {
    if (!entry.landed) this.#ownChange(name, entry);
    const written = this.#edits.get(name)?.written ?? entry.value;
    if (this.#settings.get(name)?.commit === "action") this.rebase([name]);
    if (same(written, entry.value) || this.#isBusy(name)) return;
    this.#show(name, written ?? null);
    this.#tell({ name, value: written ?? null, previous: entry.value, phase: "change", origin: "user" });
  }
  /** @param {[string, Entry][]} entries */
  #refuse(entries) {
    for (const [name, entry] of entries) {
      const later = this.#drags.get(name) ?? this.#pending.get(name);
      if (later) {
        if (entry.previewed) Object.assign(later, { saved: entry.saved, previewed: true });
        continue;
      }
      if (entry.previewed) this.#putBack(new Map([[name, entry.saved]]));
      if (!this.#edits.get(name)?.wrote) this.#edits.delete(name);
      const value = this.#source.read(name) ?? null;
      if (!this.#isBusy(name)) this.#show(name, value);
      this.#tell({ name, value, previous: entry.value, phase: "change", origin: "rejected" });
    }
  }

  /** The user, or a later change of this window, has the field. @param {string} name */
  #isBusy(name) { return [this.#drags, this.#typing, this.#pending, this.#waiting].some(names => names.has(name)); }

  /* ---------- changes of the document ---------- */

  /** From the document's update hook. @param {Record<string, any>} changes @param {Record<string, any>} [options] @param {string} [userId] */
  updated(changes, options = {}, userId) {
    if (this.state === "closed") return;
    const paths = Object.keys(flatten(changes)).filter(path => path !== "_id");
    const own = options[SESSION_OPTION] === this.id;
    const byAction = !own && this.#acting > 0 && userId === this.#given.userId;
    const names = [...this.#knownNames()].filter(name => !this.#leftOut.has(name) && this.#reached(name, paths));
    if (own) return names.forEach(name => this.#ownChange(name, this.#sending.get(name)));
    const befores = new Map(names.map(name => [name, this.#expected(name)]));
    const following = byAction ? [] : names.filter(name => this.#follows(name));
    for (const path of paths) if (!following.some(name => overlaps(name, path))) this.#source.setOpeningAt(path, this.#source.readAt(path));
    for (const name of names) this.#outsideChange(name, { previous: befores.get(name), follows: following.includes(name), origin: byAction ? "action" : this.#fromMap(name, userId) });
  }

  #knownNames() {
    const names = new Set([...this.#settings.keys(), ...this.#edits.keys(), ...this.#drags.keys(), ...this.#pending.keys(), ...this.#sending.keys(), ...this.#waiting.keys(), ...this.#drafts.keys()]);
    for (const root of this.#roots) for (const el of namedFields(root)) names.add(el.getAttribute("name") ?? "");
    for (const { follows = [] } of this.#settings.values()) for (const name of follows) names.add(name);
    return names;
  }
  /** A store hides which paths are its own, so a change of its value shows by comparison. @param {string} name @param {string[]} paths */
  #reached(name, paths) {
    if (this.#source.storeOf(name)) return this.#sending.has(name) || !same(this.#source.read(name), this.#expected(name));
    return paths.some(path => overlaps(name, path));
  }
  /** What the document held for a name before the update that just landed. @param {string} name */
  #expected(name) {
    const drag = this.#drags.get(name), edit = this.#edits.get(name);
    if (drag) return drag.value;
    return edit?.wrote ? edit.written : this.#source.opening(name);
  }
  /** @param {string} name */
  #follows(name) {
    return [...this.#edits.keys()].some(edited => this.#settings.get(edited)?.follows?.includes(name));
  }
  /** @param {string} name @param {string} [userId] @returns {Origin} */
  #fromMap(name, userId) {
    const dragged = this.#onMap.delete(name);
    return dragged && userId === this.#given.userId ? "map" : "remote";
  }

  /** Foundry may have cleaned the value, so what counts as written is what the document holds. @param {string} name @param {Entry} [entry] */
  #ownChange(name, entry) {
    const drag = this.#drags.get(name), edit = this.#edits.get(name);
    if (entry) {
      if (edit) Object.assign(edit, { wrote: true, written: this.#source.read(name) });
      entry.landed = true;
    }
    if (drag) this.#dragOn(name, drag);
    else if (!entry && !this.#isBusy(name)) this.#showSaved(name);
  }

  /** The update wrote over a preview in progress: what it brought is the saved value now, and the preview goes on. @param {string} name @param {{ value: unknown, saved: unknown }} drag */
  #dragOn(name, drag) {
    drag.saved = this.#source.read(name);
    this.#putBack(new Map([[name, drag.value]]));
  }

  /** @param {string} name @param {{ previous: unknown, follows: boolean, origin: Origin }} change */
  #outsideChange(name, { previous, follows, origin }) {
    const now = this.#source.read(name), drag = this.#drags.get(name);
    this.#drafts.delete(name);
    if (follows) this.#edits.set(name, { wrote: true, written: now });
    else {
      const entries = [this.#pending.get(name), this.#sending.get(name)].filter(entry => !!entry);
      this.#source.setOpening(name, now);
      for (const entry of entries) entry.saved = now;
      if (entries.length || this.#waiting.has(name)) this.#edits.set(name, { wrote: false });
      else this.#edits.delete(name);
    }
    if (drag) return this.#dragOn(name, drag);
    if (!this.#isBusy(name)) this.#show(name, now ?? null);
    this.#tell({ name, value: now ?? null, previous: previous ?? null, phase: "change", origin });
  }

  /** The object as a drag on the canvas shows it, before its drop is saved. @param {Readonly<Record<string, unknown>>} values */
  mapMoved(values) {
    if (this.state !== "open") return;
    for (const [name, value] of Object.entries(values)) {
      const saved = this.get(name), previous = this.#onMap.has(name) ? this.#onMap.get(name) : saved;
      if (this.#isBusy(name) || this.#sending.has(name) || same(previous, value)) continue;
      if (same(saved, value)) this.#onMap.delete(name); else this.#onMap.set(name, value);
      this.#show(name, value, "input");
      this.#tell({ name, value, previous, phase: "input", origin: "map" });
    }
  }

  /* ---------- actions, opening values, the Preview switch ---------- */

  /** @param {() => unknown | Promise<unknown>} action @param {readonly string[]} [names] */
  async act(action, names = []) {
    if (this.state !== "open") return;
    await this.flush();
    this.#acting++;
    try { await action(); }
    finally {
      this.#acting--;
      await this.flush();
      this.rebase(names);
    }
  }

  /** @param {readonly string[]} names */
  rebase(names) {
    for (const name of names) {
      const entry = this.#drags.get(name) ?? this.#pending.get(name) ?? this.#sending.get(name);
      this.#source.setOpening(name, entry ? entry.value : this.#source.read(name));
      this.#edits.delete(name);
    }
  }

  /** @param {boolean} on */
  hold(on) {
    if (!this.live || this.state !== "open" || on === this.held) return;
    this.held = on;
    if (!on) return this.#release();
    for (const name of [...this.#edits.keys(), ...this.#drags.keys()]) this.#waiting.set(name, this.get(name));
    this.#dropUnsent();
    for (const name of this.#waiting.keys()) {
      const opening = this.#source.opening(name);
      if (this.#edits.has(name)) this.#queue(name, { value: opening, previewed: false });
      this.#tell({ name, value: opening ?? null, previous: this.#waiting.get(name), phase: "change", origin: "user" });
    }
    this.#markWaiting();
  }
  #release() {
    const waiting = [...this.#waiting];
    this.#waiting.clear();
    this.#markWaiting();
    for (const [name, value] of waiting) this.#commit(name, value);
  }

  /* ---------- a redraw by Foundry ---------- */

  /** While its fields leave the page, their events are the browser's and no edit. */
  suspend() {
    this.#suspended = true;
    const focused = this.#root?.ownerDocument.activeElement;
    this.#leaving = focused && this.#root?.contains(focused) ? rowOf(focused) : null;
  }

  /** Foundry drew its rows from the document, which lacks what is still on its way. */
  redrawn() {
    this.#suspended = false;
    this.#leaving = null;
    for (const [name, { el, value }] of this.#cut) {
      this.#take(name, value, "input");
      this.#show(name, value, "input", { except: el });
    }
    this.#cut.clear();
    for (const name of new Set([...this.#stale, ...this.#pending.keys(), ...this.#sending.keys(), ...this.#waiting.keys()])) if (!this.#typing.has(name)) this.#showSaved(name);
    this.#stale.clear();
    this.#markWaiting();
    // The browser ends a slider's drag as the slider leaves the page, though it has the focus again.
    this.#settle(isSlider(this.#root?.ownerDocument.activeElement) ? this.#root : null);
    this.#noteHidden();
  }

  /* ---------- Update and close ---------- */

  /** @param {Readonly<Record<string, unknown>>} formData @returns {Record<string, unknown>} */
  submitData(formData) {
    if (!this.live) return formData;
    const data = expand(flatten(formData));
    const shown = this.#root ? namedFields(this.#root).filter(el => !el.disabled && !el.matches(":disabled")).map(el => el.getAttribute("name") ?? "") : [];
    const stored = [...this.#settings.keys()].filter(name => this.#source.storeOf(name));
    /** @type {Map<string, unknown>} */
    const throughStores = new Map();
    for (const name of new Set([...shown, ...stored, ...this.#leftOut.keys()])) {
      const passes = (this.edited(name) || this.#setByScript(name)) && !this.#leftOut.has(name), store = this.#source.storeOf(name);
      if (passes && !store) continue;
      const given = getPath(data, name);
      if (passes) throughStores.set(name, given === undefined ? this.#shownValue(name) : given);
      deletePath(data, name, { prune: true });
    }
    return expand({ ...flatten(data), ...this.#source.changesFor(throughStores) });
  }

  /**
   * A real submit: `send` passes the data on to Foundry. Only one that succeeds keeps the edits.
   * @template T @param {Readonly<Record<string, unknown>>} formData @param {object} options @param {(data: Record<string, unknown>, options: object) => Promise<T>} send
   */
  async submit(formData, options, send) {
    if (!this.live) {
      const result = await send(formData, options);
      this.#kept = true;
      return result;
    }
    for (const [name, { value }] of [...this.#drags]) this.#commit(name, value);
    const data = this.submitData(formData);
    await this.flush();
    const result = await send(data, { ...options, [SESSION_OPTION]: this.id });
    this.held = false;
    this.#waiting.clear();
    this.#markWaiting();
    this.#edits.clear();
    this.#source.reopen();
    this.#kept = true;
    return result;
  }

  /** @param {{ submitted?: boolean }} [how] */
  close({ submitted = false } = {}) { return this.#ending ??= this.#end(submitted || this.#kept); }

  /** @param {boolean} kept @returns {Promise<"kept" | "restored">} */
  async #end(kept) {
    this.state = "closing";
    const unsent = [...this.#pending, ...this.#drags].map(([name, { value }]) => ({ name, value }));
    this.#dropUnsent();
    for (const { name, value } of unsent) this.#tell({ name, value: this.#source.read(name) ?? null, previous: value, phase: "change", origin: "restore" });
    await this.#running;
    if (this.live && !kept) await this.#restore();
    this.#deliver();
    this.state = "closed";
    this.#ends.abort();
    const how = kept ? "kept" : "restored";
    this.#resolveClosed(how);
    return how;
  }

  async #restore() {
    /** @type {Map<string, unknown>} */
    const values = new Map();
    for (const [name, { wrote, written }] of this.#edits) {
      const now = this.#source.read(name), opening = this.#source.opening(name);
      if (wrote && same(now, written) && !identical(now, opening)) values.set(name, opening);
    }
    if (!values.size) return;
    const before = new Map([...values.keys()].map(name => [name, this.#source.read(name)]));
    try { await this.#update(values); }
    catch (error) { return this.#given.tell("restore", error); }
    for (const [name, value] of values) this.#tell({ name, value: value ?? null, previous: before.get(name) ?? null, phase: "change", origin: "restore" });
  }

  /* ---------- news for subscribers ---------- */

  /** @param {Change} change */
  #tell(change) {
    if (!this.#news.length) queueMicrotask(() => this.#deliver());
    this.#news.push(change);
  }
  #deliver() {
    const news = this.#news;
    this.#news = [];
    if (!news.length) return;
    for (const { listener, names } of [...this.#subscribers]) {
      const heard = names ? news.filter(({ name }) => names.some(wanted => (wanted.endsWith(".") ? name.startsWith(wanted) : name === wanted))) : news;
      if (!heard.length) continue;
      try { listener(heard); }
      catch (error) { this.#given.report("a subscriber of the window's edits failed", error); }
    }
  }
}

/** @param {Element | null | undefined} el */
const isSlider = el => el?.tagName === "INPUT" && /** @type {HTMLInputElement} */ (el).type === "range";

/** A number box that is empty while the user is in it, or holds a lone sign. @param {HTMLInputElement} el */
function isHalfTyped(el) {
  return el.type === "number" && (el.validity?.badInput || (el.value === "" && el.ownerDocument.activeElement === el));
}
