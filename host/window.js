import { createFolds, UNFOLDED } from "../components/folds.js";
import { createFoundryNumbers } from "../components/foundry-numbers.js";
import { watchSlides } from "../components/slide.js";
import { fieldsNamed, namedFields, rowOf } from "../session/fields.js";
import { LiveSession } from "../session/index.js";
import { recordFocus, restoreFocus } from "./focus.js";
import { controlsIn, controlsOf, Marks } from "./marks.js";
import { installStyle, SECTION } from "./style.js";

/** @import { Schema } from "../lib/schema" */
/** @import { Store } from "../session/session" */
/** @import { Contribution, FieldHandle, Mounted, Release, SectionHandle, SectionRef, WindowHost, WindowKind } from "./host" */
/** @import { Focus } from "./focus.js" */
/** @import { Target } from "./marks.js" */

/** Where a place starts: its sections go after an element, or before it. @typedef {{ after: Element } | { before: Element }} Anchor */
/**
 * What the host needs to know of one of Foundry's windows.
 * @typedef {object} Adapter
 * @property {WindowKind} kind
 * @property {string} documentName
 * @property {string} sheet the class whose hooks and methods the host follows
 * @property {readonly string[]} places top to bottom
 * @property {(root: HTMLElement, place: string, placed: HTMLElement[]) => Anchor | null} anchor
 * @property {(root: HTMLElement, ref: SectionRef) => HTMLElement | null} oldSection a section that a release from before the host drew
 * @property {{ schema: Schema, stores: Readonly<Record<string, Store>> }} [own] Foundry's own fields that a store keeps
 * @property {Readonly<Record<string, object>>} [ranges] sliders for number boxes of Foundry's own, by field name
 * @property {(document: any) => Record<string, unknown>} shape what a drag on the canvas changes, by field name
 */
/** @typedef {{ contribution: Contribution<any>, target: HTMLElement, mounted: Mounted | null }} Section */

/** @param {SectionRef} ref */
export const refKey = ({ module, id }) => `${module}.${id}`;

/** @param {Contribution<any>} contribution */
export const fieldNames = ({ schema }) => (schema ? schema.settings.map(({ key }) => schema.name(key)) : []);

/** False once the object or its scene is deleted: an object stays in the collection of a deleted scene. @param {any} document */
const isInWorld = document => !!document.collection?.has(document.id) && (!document.parent || !!document.parent.collection?.has(document.parent.id));

/** One open window. @implements {WindowHost} */
export class OpenWindow {
  /** @type {HTMLElement | null} */ root = null;
  #closing = new AbortController();
  #marks = new Marks();
  /** @type {Map<string, Section>} */ #sections = new Map();
  /** What each stand-in holds back while it is shown. @type {Map<string, Release>} */ #retired = new Map();
  /** @type {Map<string, HTMLLabelElement>} */ #switches = new Map();
  /** @type {Set<() => void>} */ #listeners = new Set();
  /** @type {Focus | null} */ #focus = null;
  #folds;
  #numbers;
  #given;

  /**
   * @param {object} given
   * @param {any} given.app
   * @param {Adapter} given.adapter
   * @param {boolean} given.live
   * @param {readonly Contribution<any>[]} given.contributions in their order
   * @param {(message: string, error: unknown) => void} given.report
   * @param {(problem: "rejected" | "restore", error: unknown) => void} given.tell
   */
  constructor(given) {
    const { app, adapter, live, contributions, report, tell } = given;
    this.#given = given;
    this.app = app;
    this.document = app.document;
    this.kind = adapter.kind;
    this.#folds = createFolds({ P: "panel", storeKey: `panel-kit.${adapter.kind}.collapsed` });
    this.#numbers = createFoundryNumbers({ P: "panel", ranges: adapter.ranges });
    this.session = new LiveSession({
      document: app.document, live, report, tell, userId: game.user.id,
      writable: () => isInWorld(app.document)
    });
    if (adapter.own) this.#learn({ ref: { module: "foundry", id: adapter.kind }, ...adapter.own });
    // A field that two share belongs to the one that stands in, so that one is read last.
    const standIns = contributions.filter(({ standsInFor }) => standsInFor?.length);
    for (const contribution of [...contributions.filter(other => !standIns.includes(other)), ...standIns]) this.#learn(contribution);
  }

  get signal() { return this.#closing.signal; }

  /** @param {{ ref: SectionRef, schema?: Schema, stores?: Readonly<Record<string, Store>> }} section */
  #learn({ ref, schema, stores = {} }) {
    try {
      for (const [id, store] of Object.entries(stores)) this.session.registerStore(`${ref.module}.${id}`, store);
      if (schema) this.session.learn(schema);
    } catch (error) { this.#given.report(`the settings of the section ${refKey(ref)} were not taken`, error); }
  }

  /* ---------- handles ---------- */

  /** @param {string} name @returns {FieldHandle} */
  field(name) {
    const element = () => (this.root && fieldsNamed(this.root, name)[0]) ?? null;
    /** @returns {Target | null} */
    const find = () => {
      const el = element(), row = rowOf(el);
      return el && { box: row ?? el, controls: controlsOf(el, row), noteAt: note => (row ?? el).after(note) };
    };
    /** @param {"lock" | "hide" | "dim"} state @returns {(reason: string, note?: string) => Release} */
    const mark = state => (reason, note) => this.#marks.add(`field:${name}`, find, state, reason, note);
    return { name, get element() { return element(); }, get row() { return rowOf(element()); }, lock: mark("lock"), hide: mark("hide"), dim: mark("dim") };
  }

  /** @param {SectionRef} ref @returns {SectionHandle} */
  section(ref) {
    const isRetired = () => [...this.#sections.values()].some(({ contribution, mounted }) => mounted && contribution.standsInFor?.some(other => refKey(other) === refKey(ref)));
    /** @param {"hide" | "dim"} state @returns {(reason: string, note?: string) => Release} */
    const mark = state => (reason, note) => this.#marks.add(`section:${refKey(ref)}`, () => this.#sectionTarget(ref), state, reason, note);
    const isPresent = () => !!this.#elementOf(ref) && !isRetired();
    return { ref, get present() { return isPresent(); }, hide: mark("hide"), dim: mark("dim") };
  }

  /** @param {SectionRef} ref @returns {HTMLElement | null} */
  #elementOf(ref) {
    const section = this.#sections.get(refKey(ref));
    if (section) return section.mounted && section.target;
    return this.root && this.#given.adapter.oldSection(this.root, ref);
  }
  /** @param {SectionRef} ref @returns {Target | null} */
  #sectionTarget(ref) {
    const box = this.#elementOf(ref);
    if (!box) return null;
    return { box, controls: controlsIn(box), noteAt: note => { const legend = box.querySelector(":scope > legend"); if (legend) legend.after(note); else box.prepend(note); } };
  }

  /** @param {{ key: string, label: string, hint?: string, checked: boolean, onChange(checked: boolean): void }} options @returns {Release} */
  footerSwitch({ key, label, hint, checked, onChange }) {
    this.#switches.get(key)?.remove();
    const page = this.root?.ownerDocument ?? document, wrap = page.createElement("label"), box = page.createElement("input"), words = page.createElement("span");
    wrap.className = "panel-footer-switch";
    wrap.dataset.panelSwitch = key;
    if (hint) wrap.dataset.tooltip = hint;
    Object.assign(box, { type: "checkbox", checked });
    words.textContent = label;
    wrap.append(box, words);
    // Kept from the form, which would take it for one of its own.
    for (const type of ["input", "change"]) box.addEventListener(type, ev => ev.stopPropagation());
    box.addEventListener("change", () => onChange(box.checked));
    this.#switches.set(key, wrap);
    this.#placeSwitches();
    return () => {
      wrap.remove();
      if (this.#switches.get(key) === wrap) this.#switches.delete(key);
    };
  }
  #placeSwitches() {
    const submit = this.root?.querySelector('button[type="submit"]');
    if (!submit || !this.#switches.size) return;
    submit.parentElement?.classList.add("panel-footer-row");
    for (const wrap of this.#switches.values()) if (!wrap.isConnected) submit.before(wrap);
  }

  /** @param {() => void} listener @returns {Release} */
  onRedraw(listener) {
    this.#listeners.add(listener);
    return () => { this.#listeners.delete(listener); };
  }

  /** A window that a slide or the user gave a height keeps it. */
  fit() {
    if (typeof this.app.position?.height === "number") return;
    try { this.app.setPosition({ height: "auto" }); }
    catch { /* the window is closing */ }
  }

  /* ---------- a redraw by Foundry ---------- */

  /** Foundry is about to replace these parts of the window: its sections leave the page first. @param {readonly string[]} [parts] all, when left out */
  lift(parts) {
    const { root } = this;
    if (!root) return;
    watchSlides(root, this.app).rest();
    this.#focus = recordFocus(root);
    this.session.suspend();
    const goes = parts?.map(part => root.querySelector(`[data-application-part="${part}"]`));
    for (const { target } of this.#sections.values()) if (!goes || goes.some(part => part?.contains(target))) target.remove();
  }

  /** Foundry drew the window: its sections go back to their places. */
  drawn() {
    const first = !this.root, root = this.root = /** @type {HTMLElement} */ (this.app.element);
    installStyle(root.ownerDocument);
    watchSlides(root, this.app).rest();
    this.#guard("Foundry's own numbers could not be made to drag", () => this.#numbers.dress(this.document, root));
    if (first) this.session.watch(root);
    this.#mountSections(root);
    this.#placeSwitches();
    this.#marks.apply();
    restoreFocus(root, this.#focus, name => this.session.isTyping(name));
    this.#focus = null;
    this.session.redrawn();
    if (!first) for (const listener of [...this.#listeners]) this.#guard("a listener of the window's redraws failed", listener);
    this.fit();
    // Once every other render hook has run, a neighbour's own rows and sections are there too.
    queueMicrotask(() => { if (!this.signal.aborted) this.#arrange(root); });
  }
  /** @param {HTMLElement} root */
  #arrange(root) {
    this.#place(root);
    this.#retire(root);
    this.#marks.apply();
    // A kit from before the host folds sections in a task of its own, queued beside this one. What it folds is left to it.
    queueMicrotask(() => { if (!this.signal.aborted) this.#fold(root); });
  }
  /** @param {HTMLElement} root */
  #fold(root) {
    this.#guard("the sections could not be made to fold", () => this.#folds.makeDialogCollapsibles(this.app, root.querySelector(".window-content") ?? root));
    if (root.querySelector(".panel-collapsed")) this.fit();
  }

  /** @template T @param {string} what @param {() => T} fn @returns {T | null} */
  #guard(what, fn) {
    try { return fn(); }
    catch (error) { this.#given.report(what, error); return null; }
  }

  /** @param {HTMLElement} root */
  #mountSections(root) {
    /** @type {Section[]} */
    const fresh = [];
    for (const contribution of this.#given.contributions) {
      const key = refKey(contribution.ref), section = this.#sections.get(key);
      const wanted = this.#guard(`the section ${key} could not say whether it applies`, () => (contribution.when ? contribution.when(this) : true));
      if (!wanted) { if (section) this.#unmount(key, section); continue; }
      if (section) continue;
      const target = root.ownerDocument.createElement("div");
      target.setAttribute(SECTION, key);
      target.toggleAttribute(UNFOLDED, contribution.folds === false);
      const made = { contribution, target, mounted: null };
      this.#sections.set(key, made);
      fresh.push(made);
    }
    this.#place(root);
    for (const section of fresh) {
      const key = refKey(section.contribution.ref);
      section.mounted = this.#guard(`the section ${key} failed to open`, () => section.contribution.mount(section.target, this));
      if (!section.mounted) this.#unmount(key, section);
    }
    this.#retire(root);
  }

  /** @param {string} key @param {Section} section */
  #unmount(key, { target, mounted }) {
    this.#sections.delete(key);
    if (mounted) this.#guard(`the section ${key} failed to close`, () => mounted.destroy());
    target.remove();
  }

  /** Sections take their places. @param {HTMLElement} root */
  #place(root) {
    const { adapter } = this.#given;
    /** @type {HTMLElement[]} */
    const placed = [];
    for (const place of adapter.places) {
      const targets = this.#given.contributions.filter(contribution => contribution.place === place).map(({ ref }) => this.#sections.get(refKey(ref))?.target).filter(target => !!target);
      const anchor = targets.length ? adapter.anchor(root, place, placed) : null;
      if (anchor) putAt(anchor, targets);
      placed.push(...targets);
    }
  }

  /** The sections that others stand in for: hidden, locked and out of the saving. @param {HTMLElement} root */
  #retire(root) {
    for (const release of this.#retired.values()) release();
    this.#retired.clear();
    for (const { contribution, mounted } of this.#sections.values()) {
      if (!mounted) continue;
      for (const ref of contribution.standsInFor ?? []) this.#retired.set(refKey(ref), this.#holdBack(root, ref, contribution));
    }
  }
  /** @param {HTMLElement} root @param {SectionRef} ref @param {Contribution<any>} by @returns {Release} */
  #holdBack(root, ref, by) {
    const reason = `stand-in:${refKey(by.ref)}`, own = new Set(fieldNames(by)), key = `section:${refKey(ref)}`, find = () => this.#sectionTarget(ref);
    const known = this.#given.contributions.find(other => refKey(other.ref) === refKey(ref)), element = this.#elementOf(ref);
    const drawn = element ? namedFields(root).filter(el => element.contains(el)).map(el => el.getAttribute("name") ?? "") : [];
    const names = [...new Set([...(known ? fieldNames(known) : []), ...drawn])].filter(name => !own.has(name));
    const releases = [this.#marks.add(key, find, "hide", reason), this.#marks.add(key, find, "lock", reason), this.session.leaveOut(names)];
    return () => { for (const release of releases) release(); };
  }

  /** The window is gone. */
  dispose() {
    this.#closing.abort();
    for (const [key, section] of [...this.#sections]) this.#unmount(key, section);
  }
}

/** Puts elements at an anchor, in order, and moves only what is out of place: a moved picker rebuilds itself. @param {Anchor} anchor @param {HTMLElement[]} targets */
function putAt(anchor, targets) {
  if ("after" in anchor) {
    let last = anchor.after;
    for (const target of targets) {
      if (last.nextElementSibling !== target) last.after(target);
      last = target;
    }
    return;
  }
  let next = anchor.before;
  for (const target of targets.toReversed()) {
    if (next.previousElementSibling !== target) next.before(target);
    next = target;
  }
}
