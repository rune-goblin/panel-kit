import { windowFrame } from "./preview-frames.js";
import { store } from "./preview-store.js";
import { startingView } from "./preview-views.js";

const PLACE = ["left", "top", "width", "height"];
const SAVE_MS = 300;
const viewKey = ({ storeKey }) => `${storeKey}.view`, placeKey = ({ storeKey }) => `${storeKey}.position`;
const placeOf = position => Object.fromEntries(PLACE.filter(k => Number.isFinite(position?.[k])).map(k => [k, position[k]]));

/** What the preview window shows and does. `win` is Foundry's window round it. */
class Preview {
  ctl = null;
  pinned = false;
  stage = null;
  #parts;
  #win;
  #leave = null;
  #placeTimer = 0;

  /** parts: { P, c, def, say, attempt, storeKey, makeStage, activeControl, content, panel, split }. */
  constructor(parts, win) {
    this.#parts = parts;
    this.#win = win;
    this.view = store.get(viewKey(parts), startingView(parts.def.views ?? []));
  }
  get element() { return this.#win.element; }
  get title() {
    const { def, say, attempt } = this.#parts;
    return attempt(" title", () => String(def.title?.(this.ctl?.alive ? this.ctl : null) ?? say("cardLabel")), say("cardLabel"));
  }
  content() { return this.#parts.content(this, this.#parts.split.panelWidth()); }

  /** Show another sheet (null: none). */
  retarget(ctl) {
    if (ctl === this.ctl) return;
    this.#leave?.();
    this.ctl = ctl;
    this.#leave = ctl?.subscribe(kind => this.#on[kind]()) ?? null;
    this.#redraw();
  }
  #redraw() { if (this.#win.rendered) this.#win.render(); }
  #on = {
    values: () => { this.#refresh(); this.stage?.request(); },
    play: () => this.stage?.request(),
    bind: () => this.#redraw(),
    close: () => {
      this.pinned = false;
      this.retarget(this.#parts.activeControl());
    }
  };

  wire() {
    this.stage?.destroy();
    this.stage = null;
    const { P, c } = this.#parts, root = this.element.querySelector(`.${c("pv")}`);
    if (!this.ctl?.alive || !root) return;
    const part = name => root.querySelector(`.${c(name)}`);
    this.stage = this.#parts.makeStage({
      frame: windowFrame,
      el: { canvas: part("pv-canvas"), box: part("pv-area"), svg: part("pv-dims"), chip: part("pv-chip"), note: part("pv-note"), size: part("pv-size"), readout: part("pv-readout"), play: root.querySelector(`[data-${P}-pv="play"]`) },
      getCtl: () => this.ctl, view: () => this.view, visible: () => !this.#win.minimized
    });
    const { signal } = this.stage;
    part("pv-bar")?.addEventListener("click", ev => this.#onBar(ev), { signal });
    if (part("pv-panel")) {
      this.#parts.panel.wirePanel(part("pv-panel"), { ctl: this.ctl, window: this.#win, signal });
      this.#parts.split.wireSplit(root, this.stage);
    }
    this.#refresh();
    this.stage.request();
  }
  #refresh() {
    const { P, c } = this.#parts, panel = this.element?.querySelector(`.${c("pv-panel")}`);
    if (!this.ctl?.alive) return;
    if (panel) this.#parts.panel.refreshPanel(panel, { ctl: this.ctl, window: this.#win });
    this.element?.querySelector(`[data-${P}-pv="play"]`)?.setAttribute("aria-pressed", String(this.ctl.playing));
  }

  #onBar(ev) {
    const { P, def, attempt } = this.#parts, button = ev.target.closest(`[data-${P}-pv]`);
    if (!button) return;
    ev.preventDefault();
    const id = button.dataset[`${P}Pv`], [, view, value] = /^view:([^:]+)(?::(.*))?$/.exec(id) ?? [];
    if (id === "pin") this.#togglePin();
    else if (id === "play") this.#togglePlay(button);
    else if (view) this.#switchView(view, value);
    else attempt("", () => def.toolbar?.find(spec => spec.id === id)?.run?.(this.ctl, { window: this.#win, event: ev }));
  }
  #togglePin() {
    this.pinned = !this.pinned;
    const next = this.pinned ? this.ctl : this.#parts.activeControl() ?? this.ctl;
    if (next === this.ctl) this.#win.render(); else this.retarget(next);
  }
  #togglePlay(button) {
    this.ctl.playing = !this.ctl.playing;
    button.setAttribute("aria-pressed", String(this.ctl.playing));
  }
  #switchView(id, value) {
    const { P, def } = this.#parts, spec = def.views?.find(view => view.id === id);
    if (!spec) return;
    const chosen = spec.options ? spec.options.find(option => String(option.value) === value)?.value ?? value : !this.view[id];
    this.view = { ...this.view, [id]: chosen };
    store.set(viewKey(this.#parts), this.view);
    const pressed = spec.options ? `view:${id}:${chosen}` : chosen && `view:${id}`;
    for (const button of this.element.querySelectorAll(`[data-${P}-pv="view:${id}"], [data-${P}-pv^="view:${id}:"]`)) button.setAttribute("aria-pressed", String(button.dataset[`${P}Pv`] === pressed));
    this.stage?.request();
  }

  savePlaceSoon() {
    clearTimeout(this.#placeTimer);
    this.#placeTimer = setTimeout(() => this.#savePlace(), SAVE_MS);
  }
  #savePlace() {
    const place = placeOf(this.#win.position);
    if (Object.keys(place).length) store.set(placeKey(this.#parts), place);
  }
  close() {
    clearTimeout(this.#placeTimer);
    this.#savePlace();
    this.stage?.destroy();
    this.#leave?.();
  }
}

/** Foundry's window round a Preview. Its base class exists only once Foundry has loaded. */
const windowClass = (Base, makePreview, onClosed) => class KitPreview extends Base {
  preview = makePreview(this);
  get title() { return this.preview.title; }
  async _renderHTML() { return this.preview.content(); }
  _replaceHTML(result, el) { el.replaceChildren(result); }
  async _onRender(context, options) { await super._onRender(context, options); this.preview.wire(); }
  _onPosition(position) { super._onPosition(position); this.preview?.savePlaceSoon(); }
  async maximize(...args) { await super.maximize(...args); this.preview.stage?.request(); }
  _onClose(options) { super._onClose(options); this.preview.close(); onClosed(); }
};

/** The one preview window, which follows the sheet used last. */
export function createWindow({ installStyles, onActiveControl, ...parts }) {
  const { P, c, def, say, activeControl } = parts;
  let win = null, Window = null;

  /** The sheet the open window shows (null: closed, minimised or none). */
  function windowTarget() { return win?.rendered && !win.minimized ? win.preview.ctl : null; }
  onActiveControl(ctl => { if (win && !win.preview.pinned) win.preview.retarget(ctl); });

  function create(Base) {
    Window ??= windowClass(Base, given => new Preview(parts, given), () => {
      const { ctl } = win.preview;
      win = null;
      ctl?.card?.request();   // the sheet's card plays again
    });
    return new Window({
      id: def.id ?? `${P}-preview`,
      classes: [c("preview-app"), ...(def.classes ?? [])],
      window: { title: say("cardLabel"), icon: def.icon ?? "fa-solid fa-image", resizable: true },
      position: { width: 820, height: 520, ...def.size, ...placeOf(store.get(placeKey(parts))) }
    });
  }

  /** Open the window on a sheet's controller (or bring it to the front, now showing that sheet). */
  async function open(ctl = activeControl()) {
    installStyles();
    const Base = globalThis.foundry?.applications?.api?.ApplicationV2;
    if (!Base) { console.warn(`${P} | panel kit: the preview window needs Foundry's ApplicationV2`); return null; }
    win ??= create(Base);
    win.preview.retarget(ctl);
    if (win.minimized) await win.maximize();
    if (win.rendered) win.bringToFront(); else await win.render({ force: true });
    return win;
  }

  return { open, windowTarget, window: () => win };
}
