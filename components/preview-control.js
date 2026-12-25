import { isNum } from "../lib/numbers.js";
import { fire } from "./events.js";
import { cssName } from "./text.js";
import { elementOf } from "./window.js";

const COMMIT_MS = 300;   // a scroll or key gesture fires change this long after its last step

/** One open sheet, as its card and the preview window read and set it. */
export class CardControl {
  impl = null;
  card = null;   // the in-sheet card (a Stage)
  #parts;
  #subs = new Set();
  #owed = new Set();   // fields set with input during a gesture, still owed a change
  #gestures = 0;
  #timer = 0;
  #frame = 0;
  #playing;
  #binding = null;

  /** parts: { fieldValue, showValue, attempt, raf }. */
  constructor(app, { playing, ...parts }) {
    this.app = app;
    this.#parts = parts;
    this.#playing = playing;
  }

  /** Takes a freshly drawn section, and lets go of the last one. Returns the signal that ends with it. */
  attach(impl) {
    this.detach();
    this.impl = impl;
    this.#binding = new AbortController();
    return this.#binding.signal;
  }
  detach() {
    this.#binding?.abort();
    this.#binding = null;
    this.card?.destroy();
    this.card = null;
  }
  close() {
    this.commit();
    this.detach();
    this.notify("close");
    this.impl = null;
    this.#subs.clear();
  }

  get doc() { return this.impl?.doc ?? this.app?.document ?? null; }
  get root() { return this.impl?.root ?? null; }
  /** Bound to a section that's still on the page. */
  get alive() { return !!this.root?.isConnected; }
  get closing() {
    const states = this.app?.constructor?.RENDER_STATES;
    return !!states && [states.CLOSING, states.CLOSED].includes(this.app.state);
  }
  /** Where fields are looked for: every tab of the sheet. */
  get scope() { return this.impl?.scope ?? this.#sheet() ?? this.impl?.form ?? this.root; }
  #sheet() {
    const element = elementOf(this.app);
    return element?.contains(this.root) ? element : this.root?.closest(".application");
  }

  /** A key's field name (the module's `name`; else the key is the name). */
  name(k) { return this.impl?.name?.(k) ?? k; }
  /** The sheet's field for a key or a full name, wherever it is in the sheet (another tab too). */
  field(k) { return this.impl?.field?.(k) || (this.#find(this.name(k)) ?? this.#find(k)); }
  #find(name) { return this.scope?.querySelector(`[name="${cssName(name)}"]`) ?? null; }
  /** A field's value typed for saving (kit.fieldValue), or the module's own reading. */
  value(k) { return this.impl?.value ? this.impl.value(k) : this.#parts.fieldValue(this.field(k)); }
  /** A number field's value; blank: `dflt`, else the module's default for it, else its placeholder, else 0. */
  num(k, dflt) {
    if (this.impl?.num) return this.impl.num(k);
    const el = this.field(k);
    return Number(isNum(el?.value) ? el.value : dflt ?? this.impl?.defaults?.[k] ?? el?.placeholder) || 0;
  }
  /** Every value the card draws from (the module's own reading). */
  values() { return this.impl?.values?.() ?? {}; }

  /**
   * Set fields by key (→ the module's name for it): values as text, a boolean for a tick box, "" or null for blank.
   * During a gesture (a drag, a scroll, keys) only input fires; change comes once when it ends. Outside one, or
   * with commit: true, both fire at once.
   */
  set(patch, { commit } = {}) {
    for (const [k, v] of Object.entries(patch ?? {})) this.setRaw(this.name(k), v, "input");
    if (commit ?? !this.#gestures) this.commit();
  }
  /** Set one sheet field by its full name, firing `type` ("input" or "change") as if typed there. */
  setRaw(name, value, type = "change") {
    const el = this.field(name);
    if (!el) return false;
    this.#parts.showValue(el, el.type === "checkbox" ? value === true || value === "true" : value);
    fire(el, type);
    if (type === "input") this.#owed.add(el); else this.#owed.delete(el);
    return true;
  }

  beginGesture() { this.#gestures++; }
  endGesture() { this.#gestures--; }
  /** Fire change on every field set with input since the last commit (once each); a closing sheet gets none. */
  commit() {
    const fields = [...this.#owed];
    this.forget();
    if (this.closing) return;
    for (const el of fields) if (el.isConnected) fire(el, "change");
  }
  /** Drop the changes still owed. */
  forget() { clearTimeout(this.#timer); this.#owed.clear(); }
  commitSoon(ms = COMMIT_MS) { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.commit(), ms); }
  /** Reset (the module's own, with its own confirm). */
  reset() { return this.impl?.reset?.(this); }

  /** Play the card's motion (per sheet, kept across re-renders). */
  get playing() { return this.#playing; }
  set playing(v) {
    if (!!v === this.#playing) return;
    this.#playing = !!v;
    this.notify("play");
    this.card?.request();
  }

  /** Something outside the sheet's fields changed what the card shows (the document saved, a token selected). */
  changed() { if (this.alive && (!this.impl.live || this.impl.live())) this.refresh(); }
  /** The sheet's values changed: the in-sheet card redraws, the window refreshes (once a frame). */
  refresh() {
    if (!this.alive) return;
    this.#frame ||= this.#parts.raf(() => {
      this.#frame = 0;
      if (!this.alive) return;
      this.card?.request();
      this.notify("values");
    });
  }

  subscribe(fn) { this.#subs.add(fn); return () => this.#subs.delete(fn); }
  /** kind: "values" (what the card shows changed), "bind" (the sheet re-rendered), "play", "close". */
  notify(kind) { for (const fn of [...this.#subs]) this.#parts.attempt("", () => fn(kind, this)); }
}
