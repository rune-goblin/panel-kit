import { isNum, blank } from "../lib/numbers.js";
import { cssName } from "./text.js";

const COMMIT_MS = 300;   // a scroll or key gesture fires change this long after its last step

/** One CardControl for each open sheet, and which sheet was used last. */
export function createControls({ P, kit, def, raf }) {
  const controls = new Map();   // app -> CardControl
  const recent = [];            // least recently used first
  const watchers = new Set();

  class CardControl {
    constructor(app) {
      this.app = app;
      this.impl = null;
      this.subs = new Set();
      this._playing = def.playing !== false;
      this._touched = new Set();   // fields set with input during a gesture, still owed a change
      this._gesture = 0;
      this._commit = 0;
      this.card = null;            // the in-sheet card (a Stage)
    }
    get doc() { return this.impl?.doc ?? this.app?.document ?? null; }
    get root() { return this.impl?.root ?? null; }
    /** Bound to a section that's still on the page. */
    get alive() { return !!this.impl?.root?.isConnected; }
    get closing() {
      const states = this.app?.constructor?.RENDER_STATES;
      return !!states && [states.CLOSING, states.CLOSED].includes(this.app.state);
    }
    /** Where fields are looked for: the whole sheet (every tab), not only the section. */
    get scope() {
      const r = this.impl?.root;
      return this.impl?.scope ?? (this.app?.element?.contains?.(r) ? this.app.element : null) ?? r?.closest?.(".application") ?? this.impl?.form ?? r ?? null;
    }
    /** A key's field name (the module's `name`; else the key is the name). */
    name(k) { return this.impl?.name?.(k) ?? k; }
    /** The sheet's field for a key or a full name, wherever it is in the sheet (another tab too). */
    field(k) {
      const own = this.impl?.field?.(k);
      if (own) return own;
      const scope = this.scope;
      if (!scope?.querySelector) return null;
      const find = n => scope.querySelector(`[name="${cssName(n)}"]`);
      return find(this.name(k)) ?? find(k);
    }
    /** A field's value typed for saving (kit.fieldValue), or the module's own reading. */
    value(k) { return this.impl?.value ? this.impl.value(k) : kit.fieldValue(this.field(k)); }
    /** A number field's value; blank: `dflt`, else the module's default for it, else its placeholder, else 0. */
    num(k, dflt) {
      if (this.impl?.num) return this.impl.num(k);
      const el = this.field(k);
      const v = el?.value;
      if (isNum(v)) return Number(v);
      const d = dflt ?? this.impl?.defaults?.[k] ?? (isNum(el?.placeholder) ? el.placeholder : 0);
      return Number(d) || 0;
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
      if (commit ?? !this._gesture) this.commit();
    }
    /** Set one sheet field by its full name, firing `type` ("input" or "change") as if typed there. */
    setRaw(name, value, type = "change") {
      const el = this.field(name);
      if (!el) return false;
      if (el.type === "checkbox") el.checked = value === true || value === "true";
      else {
        const text = blank(value) ? "" : String(value);
        try { el.value = text; } catch { /* read-only */ }
      }
      el.dispatchEvent(new Event(type, { bubbles: true }));
      if (type === "input") this._touched.add(el); else this._touched.delete(el);
      return true;
    }
    /** Fire change on every field set with input since the last commit (once each); a closing sheet gets none. */
    commit() {
      const els = [...this._touched];
      this.forget();
      if (this.closing) return;
      for (const el of els) if (el.isConnected) el.dispatchEvent(new Event("change", { bubbles: true }));
    }
    /** Drop the changes still owed. */
    forget() { clearTimeout(this._commit); this._commit = 0; this._touched.clear(); }
    commitSoon(ms = COMMIT_MS) { clearTimeout(this._commit); this._commit = setTimeout(() => this.commit(), ms); }
    /** Reset (the module's own, with its own confirm). */
    reset() { return this.impl?.reset?.(this); }
    /** Play the card's motion (per sheet, kept across re-renders). */
    get playing() { return this._playing; }
    set playing(v) { v = !!v; if (v === this._playing) return; this._playing = v; this.notify("play"); this.card?.request(); }
    /** Something outside the sheet's fields changed what the card shows (the document saved, a token selected). */
    changed() { pushValues(this, true); }
    subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
    /** kind: "values" (what the card shows changed), "bind" (the sheet re-rendered), "play", "close". */
    notify(kind) { for (const fn of [...this.subs]) { try { fn(kind, this); } catch (err) { console.error(`${P} | preview`, err); } } }
  }

  const closeWrapped = new WeakSet();
  /**
   * A step still waiting for its change is committed as close() is called. Later is too late: _preClose takes a
   * placeable sheet's preview away, and Foundry has no hook before it. A sheet closed because its document (or the
   * scene it's in) was deleted has nothing left to save to.
   */
  function commitOnClose(app) {
    if (typeof app?.close !== "function" || closeWrapped.has(app)) return;
    closeWrapped.add(app);
    const close = app.close;
    app.close = function (options, ...rest) {
      const ctl = controls.get(app);
      if (String(options?.renderContext ?? "").startsWith("delete")) ctl?.forget(); else ctl?.commit();
      return close.call(this, options, ...rest);
    };
  }

  const controlFor = app => {
    let ctl = controls.get(app);
    if (!ctl) { ctl = new CardControl(app); controls.set(app, ctl); commitOnClose(app); }
    return ctl;
  };
  const activeControl = () => { for (let i = recent.length - 1; i >= 0; i--) if (recent[i].alive) return recent[i]; return null; };
  const tell = () => { const ctl = activeControl(); for (const fn of [...watchers]) { try { fn(ctl); } catch (err) { console.error(`${P} | preview`, err); } } };
  /** This sheet was used (rendered, clicked, focused): the window follows it. */
  function touchControl(ctl) {
    if (!ctl) return;
    const was = activeControl();
    const i = recent.indexOf(ctl);
    if (i >= 0) recent.splice(i, 1);
    recent.push(ctl);
    if (was !== ctl) tell();
  }
  /** The sheet closed: its controller goes; the window moves to the sheet used before (or none). Idempotent. */
  function dropControl(app) {
    const ctl = controls.get(app);
    if (!ctl) return;
    controls.delete(app);
    const was = activeControl();
    const i = recent.indexOf(ctl);
    if (i >= 0) recent.splice(i, 1);
    ctl.commit();
    ctl.card?.destroy(); ctl.card = null;
    ctl._unbind?.(); ctl._unbind = null;
    ctl.notify("close");
    ctl.impl = null;
    ctl.subs.clear();
    if (was === ctl) tell();
  }
  const onActiveControl = fn => { watchers.add(fn); return () => watchers.delete(fn); };
  // Foundry fires close<Class> for every class up the chain, ApplicationV2 included: a closed sheet drops itself.
  try { globalThis.Hooks?.on?.("closeApplicationV2", app => dropControl(app)); } catch { /* no Hooks: the module drops */ }

  /** The sheet's values changed: the in-sheet card redraws, the window refreshes (once a frame). */
  function pushValues(ctl, outside = false) {
    if (!ctl.alive) return;
    if (outside && ctl.impl?.live && !ctl.impl.live()) return;
    if (ctl._push) return;
    ctl._push = raf(() => { ctl._push = 0; if (!ctl.alive) return; ctl.card?.request(); ctl.notify("values"); });
  }

  return { controls, recent, controlFor, activeControl, touchControl, dropControl, onActiveControl, pushValues };
}
