import { deletePath, expand, flatten, getPath, overlaps, same } from "../lib/paths.js";
import { operators as foundryOperators } from "../foundry/operators.js";
import { Edits } from "./edits.js";
import { fieldValue } from "./fields.js";
import { Form } from "./form.js";
import { News } from "./news.js";
import { Saving, SESSION_OPTION } from "./saving.js";
import { Source } from "./source.js";

/** @import { Schema, Setting } from "../lib/schema" */
/** @import { Change, Origin, Phase, Session, Store } from "./session" */
/** @import { Entry } from "./edits.js" */
/** @import { Field } from "./fields.js" */
/** @import { FieldEdit } from "./form.js" */
/** @import { Operators } from "./source.js" */

export { SESSION_OPTION };
export { WAITING } from "./form.js";

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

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
  /** @type {Edits} */ #edits;
  /** @type {Form} */ #form;
  /** @type {Saving} */ #saving;
  /** @type {News} */ #news;
  /** @type {Map<string, Store>} */ #stores = new Map();
  /** @type {Map<string, Setting<any, any>>} */ #settings = new Map();
  /** @type {Map<string, number>} */ #leftOut = new Map();
  /** Values that a drag on the canvas shows. @type {Map<string, unknown>} */ #onMap = new Map();

  /** @type {Promise<"kept" | "restored"> | null} */ #ending = null;
  /** @type {(how: "kept" | "restored") => void} */ #resolveClosed = () => {};
  #acting = 0;
  #kept = false;
  #userId;
  #tellUser;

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
    this.#userId = userId;
    this.#tellUser = tell;
    this.closed = new Promise(resolve => { this.#resolveClosed = resolve; });
    const isOpen = () => this.state === "open";
    this.#source = new Source(document, operators);
    this.#edits = new Edits(this.#source);
    this.#news = new News(report);
    this.#form = new Form({
      isOpen,
      takes: name => !this.#leftOut.has(name),
      valueOf: (name, el, target) => this.#typedValue(name, el, target),
      isTyping: name => this.isTyping(name),
      typed: name => { this.#edits.typing.add(name); },
      edited: edit => this.#onEdit(edit),
      left: focused => this.#settle(focused)
    });
    this.#saving = new Saving({
      id: this.id, document, source: this.#source, edits: this.#edits,
      hooks: { isOpen, writable, report, landed: (name, entry) => this.#landed(name, entry), refused: (name, entry) => this.#refused(name, entry), failed: error => tell("rejected", error) }
    });
  }

  /* ---------- values ---------- */

  /** @param {string} name @returns {unknown} */
  get(name) { return this.#edits.get(name); }
  /** @param {string} name */
  opening(name) { return this.#source.opening(name) ?? null; }
  /** @param {string} [name] */
  edited(name) { return this.#edits.edited(name); }
  /** Whether the user is in the middle of an edit there. @param {string} name */
  isTyping(name) { return this.#edits.typing.has(name); }

  /** @param {string} name @param {unknown} value @param {Phase} [phase] */
  set(name, value, phase = "change") {
    if (this.state !== "open") return;
    const releases = phase === "change" && this.#edits.drags.has(name);
    if (!releases && same(this.#edits.shown(name), value)) return;
    this.#take(name, value, phase);
    this.#form.show(name, value, phase, { always: true });
  }
  /** @param {Readonly<Record<string, unknown>>} values @param {Phase} [phase] */
  setMany(values, phase = "change") { for (const [name, value] of Object.entries(values)) this.set(name, value, phase); }

  /** @param {(changes: readonly Change[]) => void} listener @param {readonly string[]} [names] */
  subscribe(listener, names) { return this.#news.subscribe(listener, names); }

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

  /** @param {HTMLElement} root */
  watch(root) { this.#form.watch(root); }
  /** @param {HTMLElement} root */
  attach(root) { return this.#form.attach(root, name => this.#edits.shown(name)); }

  /** @param {string} name @param {Field} el @param {EventTarget | null} target */
  #typedValue(name, el, target) {
    const like = this.get(name) ?? this.opening(name);
    return fieldValue(el, { kind: this.#settings.get(name)?.stored.kind, like, empty: this.#source.blankOf(name), target });
  }

  /** @param {FieldEdit} edit */
  #onEdit({ name, el, value, phase }) {
    this.#take(name, value, phase);
    this.#form.show(name, value, phase, { except: el });
  }

  /**
   * A field left with no `change` event, because its text or slider came back to where it was, or because a redraw
   * replaced it: its preview is dropped or saved, so the field hears outside changes again.
   */
  #settle(/** @type {EventTarget | null} */ focused = null) {
    if (this.#form.suspended || this.state !== "open") return;
    for (const name of [...this.#edits.typing]) if (!this.#form.hasFocus(name, focused)) this.#rest(name);
  }
  /** @param {string} name */
  #rest(name) {
    const drag = this.#edits.drags.get(name);
    this.#edits.typing.delete(name);
    if (!drag) this.#showSaved(name);
    else if (same(drag.value, drag.saved)) this.#edits.drags.delete(name);
    else this.#take(name, drag.value, "change");
  }

  /** @param {string} name */
  #showSaved(name) { this.#form.show(name, this.#edits.shown(name)); }
  #markWaiting() { this.#form.markWaiting(this.#edits.waiting.keys()); }

  /** @param {Omit<Change, "phase"> & { phase?: Phase }} change */
  #tell({ name, value, previous, phase = "change", origin }) { this.#news.tell({ name, value, previous, phase, origin }); }

  /* ---------- preview and commit ---------- */

  /** @param {string} name @param {unknown} value @param {Phase} phase */
  #take(name, value, phase) {
    if (phase === "change") this.#edits.typing.delete(name);
    if (!this.live) return this.#draft(name, value, phase);
    if (this.held) {
      this.#edits.waiting.set(name, value);
      return this.#markWaiting();
    }
    if (phase === "input") this.#preview(name, value); else this.#commit(name, value);
  }

  /** @param {string} name @param {unknown} value @param {Phase} phase */
  #draft(name, value, phase) {
    const previous = this.get(name);
    if (same(previous, value)) return;
    this.#edits.drafts.set(name, value);
    this.#tell({ name, value, previous, phase, origin: "user" });
  }

  /** @param {string} name @param {unknown} value */
  #preview(name, value) {
    const previous = this.get(name);
    if (same(previous, value) || !this.#saving.preview(name, value)) return;
    this.#tell({ name, value, previous, phase: "input", origin: "user" });
  }

  /** @param {string} name @param {unknown} value */
  #commit(name, value) {
    const drag = this.#edits.drags.get(name), previous = drag ? drag.saved : this.get(name);
    if (!drag && same(previous, value)) return;
    this.#kept = false;
    this.#saving.queue(name, this.#edits.commit(name, value));
    this.#tell({ name, value, previous: previous ?? null, origin: "user" });
  }

  flush() { return this.#saving.flush(); }

  /** @param {string} name @param {Entry} entry */
  #landed(name, entry) {
    if (!entry.landed) this.#ownChange(name, entry);
    const written = this.#edits.made.get(name)?.written ?? entry.value;
    if (this.#settings.get(name)?.commit === "action") this.rebase([name]);
    if (same(written, entry.value) || this.#edits.isBusy(name)) return;
    this.#form.show(name, written ?? null);
    this.#tell({ name, value: written ?? null, previous: entry.value, origin: "user" });
  }

  /** @param {string} name @param {Entry} entry */
  #refused(name, entry) {
    const later = this.#edits.drags.get(name) ?? this.#edits.pending.get(name);
    if (later) {
      if (entry.previewed) Object.assign(later, { saved: entry.saved, previewed: true });
      return;
    }
    if (entry.previewed) this.#saving.putBack(new Map([[name, entry.saved]]));
    if (!this.#edits.made.get(name)?.wrote) this.#edits.made.delete(name);
    const value = this.#source.read(name) ?? null;
    if (!this.#edits.isBusy(name)) this.#form.show(name, value);
    this.#tell({ name, value, previous: entry.value, origin: "rejected" });
  }

  /* ---------- changes of the document ---------- */

  /** From the document's update hook. @param {Record<string, any>} changes @param {Record<string, any>} [options] @param {string} [userId] */
  updated(changes, options = {}, userId) {
    if (this.state === "closed") return;
    const paths = Object.keys(flatten(changes)).filter(path => path !== "_id");
    const names = [...this.#knownNames()].filter(name => !this.#leftOut.has(name) && this.#reached(name, paths));
    if (options[SESSION_OPTION] !== this.id) return this.#changedOutside(names, paths, userId);
    for (const name of names) this.#ownChange(name, this.#edits.sending.get(name));
  }

  /** @param {string[]} names @param {string[]} paths @param {string} [userId] */
  #changedOutside(names, paths, userId) {
    const byAction = this.#acting > 0 && userId === this.#userId;
    const befores = new Map(names.map(name => [name, this.#edits.expected(name)]));
    const following = byAction ? [] : names.filter(name => this.#follows(name));
    for (const path of paths) if (!following.some(name => overlaps(name, path))) this.#source.setOpeningAt(path, this.#source.readAt(path));
    for (const name of names) this.#outsideChange(name, { previous: befores.get(name), follows: following.includes(name), origin: byAction ? "action" : this.#fromMap(name, userId) });
  }

  #knownNames() {
    const followers = [...this.#settings.values()].flatMap(({ follows = [] }) => follows);
    return new Set([...this.#settings.keys(), ...this.#edits.names(), ...this.#form.names(), ...followers]);
  }
  /** A store hides which paths are its own, so a change of its value shows by comparison. @param {string} name @param {string[]} paths */
  #reached(name, paths) {
    if (this.#source.storeOf(name)) return this.#edits.sending.has(name) || !same(this.#source.read(name), this.#edits.expected(name));
    return paths.some(path => overlaps(name, path));
  }
  /** @param {string} name */
  #follows(name) {
    return [...this.#edits.made.keys()].some(edited => this.#settings.get(edited)?.follows?.includes(name));
  }
  /** @param {string} name @param {string} [userId] @returns {Origin} */
  #fromMap(name, userId) {
    const dragged = this.#onMap.delete(name);
    return dragged && userId === this.#userId ? "map" : "remote";
  }

  /** @param {string} name @param {Entry} [entry] */
  #ownChange(name, entry) {
    const drag = this.#edits.drags.get(name);
    if (entry) this.#edits.land(name, entry);
    if (drag) this.#dragOn(name, drag);
    else if (!entry && !this.#edits.isBusy(name)) this.#showSaved(name);
  }

  /** The update wrote over a preview in progress: what it brought is the saved value now, and the preview goes on. @param {string} name @param {{ value: unknown, saved: unknown }} drag */
  #dragOn(name, drag) {
    drag.saved = this.#source.read(name);
    this.#saving.putBack(new Map([[name, drag.value]]));
  }

  /** @param {string} name @param {{ previous: unknown, follows: boolean, origin: Origin }} change */
  #outsideChange(name, { previous, follows, origin }) {
    const now = this.#source.read(name), drag = this.#edits.drags.get(name);
    this.#edits.drafts.delete(name);
    if (follows) this.#edits.made.set(name, { wrote: true, written: now });
    else this.#edits.overtake(name, now);
    if (drag) return this.#dragOn(name, drag);
    if (!this.#edits.isBusy(name)) this.#form.show(name, now ?? null);
    this.#tell({ name, value: now ?? null, previous: previous ?? null, origin });
  }

  /** The object as a drag on the canvas shows it, before its drop is saved. @param {Readonly<Record<string, unknown>>} values */
  mapMoved(values) {
    if (this.state !== "open") return;
    for (const [name, value] of Object.entries(values)) if (!this.#edits.isBusy(name) && !this.#edits.sending.has(name)) this.#movedOnMap(name, value);
  }
  /** @param {string} name @param {unknown} value */
  #movedOnMap(name, value) {
    const saved = this.get(name), previous = this.#onMap.has(name) ? this.#onMap.get(name) : saved;
    if (same(previous, value)) return;
    if (same(saved, value)) this.#onMap.delete(name); else this.#onMap.set(name, value);
    this.#form.show(name, value, "input");
    this.#tell({ name, value, previous, phase: "input", origin: "map" });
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
  rebase(names) { this.#edits.rebase(names); }

  /** @param {boolean} on */
  hold(on) {
    if (!this.live || this.state !== "open") return;
    if (on === this.held) return;
    this.held = on;
    if (on) this.#holdBack(); else this.#release();
  }
  #holdBack() {
    const { made, drags, waiting } = this.#edits;
    for (const name of [...made.keys(), ...drags.keys()]) waiting.set(name, this.get(name));
    this.#saving.dropUnsent();
    for (const [name, previous] of waiting) {
      const opening = this.#source.opening(name);
      if (made.has(name)) this.#saving.queue(name, { value: opening, previewed: false });
      this.#tell({ name, value: opening ?? null, previous, origin: "user" });
    }
    this.#markWaiting();
  }
  #release() {
    const waiting = [...this.#edits.waiting];
    this.#edits.waiting.clear();
    this.#markWaiting();
    for (const [name, value] of waiting) this.#commit(name, value);
  }

  /* ---------- a redraw by Foundry ---------- */

  suspend() { this.#form.suspend(); }

  /** Foundry drew its rows from the document, which lacks what is still on its way. */
  redrawn() {
    const { cut, stale } = this.#form.resume(), { pending, sending, waiting } = this.#edits;
    for (const { name, el, value } of cut) this.#onEdit({ name, el, value, phase: "input" });
    for (const name of new Set([...stale, ...pending.keys(), ...sending.keys(), ...waiting.keys()])) if (!this.isTyping(name)) this.#showSaved(name);
    this.#markWaiting();
    this.#settle(this.#form.focusAfterRedraw());
    this.#form.noteHidden();
  }

  /* ---------- Update and close ---------- */

  /** @param {Readonly<Record<string, unknown>>} formData @returns {Record<string, unknown>} */
  submitData(formData) {
    if (!this.live) return formData;
    const data = expand(flatten(formData));
    /** @type {Map<string, unknown>} */
    const throughStores = new Map();
    for (const name of this.#submitNames()) {
      const passes = this.#passes(name), isStored = !!this.#source.storeOf(name);
      if (passes && !isStored) continue;
      const given = getPath(data, name);
      if (passes) throughStores.set(name, given === undefined ? this.#edits.shown(name) : given);
      deletePath(data, name, { prune: true });
    }
    return expand({ ...flatten(data), ...this.#source.changesFor(throughStores) });
  }
  #submitNames() {
    const stored = [...this.#settings.keys()].filter(name => this.#source.storeOf(name));
    return new Set([...this.#form.enabledNames(), ...stored, ...this.#leftOut.keys()]);
  }
  /** @param {string} name */
  #passes(name) { return !this.#leftOut.has(name) && (this.edited(name) || this.#form.setByScript(name)); }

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
    for (const [name, { value }] of [...this.#edits.drags]) this.#commit(name, value);
    const data = this.submitData(formData);
    await this.flush();
    const result = await send(data, { ...options, [SESSION_OPTION]: this.id });
    this.held = false;
    this.#edits.waiting.clear();
    this.#markWaiting();
    this.#edits.made.clear();
    this.#source.reopen();
    this.#kept = true;
    return result;
  }

  /** @param {{ submitted?: boolean }} [how] */
  close({ submitted = false } = {}) { return this.#ending ??= this.#end(submitted || this.#kept); }

  /** @param {boolean} kept @returns {Promise<"kept" | "restored">} */
  async #end(kept) {
    this.state = "closing";
    const unsent = [...this.#edits.pending, ...this.#edits.drags].map(([name, { value }]) => ({ name, value }));
    this.#saving.dropUnsent();
    for (const { name, value } of unsent) this.#tell({ name, value: this.#source.read(name) ?? null, previous: value, origin: "restore" });
    await this.#saving.running;
    if (this.live && !kept) await this.#restore();
    this.#news.deliver();
    this.state = "closed";
    this.#form.close();
    const how = kept ? "kept" : "restored";
    this.#resolveClosed(how);
    return how;
  }

  async #restore() {
    const values = this.#edits.toRestore();
    if (!values.size) return;
    const before = new Map([...values.keys()].map(name => [name, this.#source.read(name)]));
    try { await this.#saving.update(values); }
    catch (error) { return this.#tellUser("restore", error); }
    for (const [name, value] of values) this.#tell({ name, value: value ?? null, previous: before.get(name) ?? null, origin: "restore" });
  }
}
