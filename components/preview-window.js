import { cssName } from "./text.js";

const PANEL_MIN = 220, CARD_MIN = 200;   // the window's divider keeps both sides at least this wide

const store = {
  get(key, dflt) {
    try { const v = JSON.parse(localStorage.getItem(key) ?? "null"); return v && typeof v === "object" ? { ...dflt, ...v } : { ...dflt }; }
    catch { return { ...dflt }; }
  },
  set(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* not remembered */ } }
};

/** The one preview window, which follows the sheet used last. */
export function createWindow({ P, c, kit, esc, attr, icon, def, say, views, viewDefaults, labelOf, storeKey, getStage, activeControl, onActiveControl }) {
  const POS_KEY = `${storeKey}.position`, VIEW_KEY = `${storeKey}.view`, SPLIT_KEY = `${storeKey}.panel`;
  /** The panel's width: as the user left the divider, else the module's panelWidth (340). */
  const panelWidth = () => { const v = store.get(SPLIT_KEY, {}).width; return Number.isFinite(v) && v > 0 ? v : Number(def.panelWidth) || 340; };

  let instance = null;
  /** The sheet the open window shows (null: closed, minimised or none). */
  const windowTarget = () => (instance?.rendered && !instance.minimized ? instance.ctl : null);
  onActiveControl(ctl => { if (instance && !instance.pinned) instance.retarget(ctl); });

  let Cls = null;
  function windowClass() {
    if (Cls) return Cls;
    const AV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
    if (!AV2) return null;
    Cls = class KitPreview extends AV2 {
      constructor(options = {}) {
        super(options);
        this.ctl = null; this.pinned = false;
        this.view = store.get(VIEW_KEY, viewDefaults);
        this.stage = null; this._posTimer = 0;
      }
      get title() {
        const ctl = this.ctl?.alive ? this.ctl : null;
        try { return String(def.title?.(ctl) ?? say("cardLabel")); } catch { return say("cardLabel"); }
      }
      /** Show another sheet (null: none). */
      retarget(ctl) {
        if (ctl === this.ctl) return;
        this._unsub?.();
        this.ctl = ctl ?? null;
        this._unsub = this.ctl?.subscribe(kind => this._onControl(kind)) ?? null;
        if (this.rendered) this.render();
      }
      _onControl(kind) {
        if (kind === "values") { this._refresh(); this.stage?.request(); }
        else if (kind === "play") { this.stage?.request(); }
        else if (kind === "bind") { if (this.rendered) this.render(); }
        else if (kind === "close") { this.pinned = false; this.ctl = null; this._unsub?.(); this._unsub = null; this.retarget(activeControl()); if (this.rendered && !this.ctl) this.render(); }
      }
      async _renderHTML() { return content(this); }
      _replaceHTML(result, el) { el.replaceChildren(result); }
      async _onRender(context, options) { await super._onRender?.(context, options); this._wire(); }
      _onPosition(position) {
        super._onPosition?.(position);
        clearTimeout(this._posTimer);
        this._posTimer = setTimeout(() => this._savePosition(), 300);
      }
      _savePosition() {
        const p = this.position ?? {}, out = {};
        for (const k of ["left", "top", "width", "height"]) if (Number.isFinite(p[k])) out[k] = p[k];
        if (Object.keys(out).length) store.set(POS_KEY, out);
      }
      async maximize(...a) { const r = await super.maximize?.(...a); this.stage?.request(); return r; }
      _onClose(options) {
        super._onClose?.(options);
        this._savePosition();
        this._teardown();
        this._unsub?.(); this._unsub = null;
        if (instance === this) instance = null;
        // The sheet's card plays again.
        this.ctl?.card?.request();
      }
      _teardown() { this._ac?.abort(); this._ac = null; this.stage?.destroy(); this.stage = null; clearTimeout(this._posTimer); }

      _wire() {
        this._teardown();
        const root = this.element?.querySelector(`.${c("pv")}`);
        const ctl = this.ctl;
        if (!root || !ctl?.alive) return;
        const ac = this._ac = new AbortController(), sig = { signal: ac.signal };
        const q = s => root.querySelector(s);
        const panel = q(`.${c("pv-panel")}`);
        // Kit wiring for the panel's rows (sliders, collapsing sub-groups); folding one doesn't resize the window.
        if (panel) kit.ui.finish({ element: this.element, setPosition() {} }, panel);
        this.stage = new (getStage())({
          where: "window",
          el: { canvas: q(`.${c("pv-canvas")}`), box: q(`.${c("pv-area")}`), svg: q(`.${c("pv-dims")}`), chip: q(`.${c("pv-chip")}`), note: q(`.${c("pv-note")}`), size: q(`.${c("pv-size")}`), readout: q(`.${c("pv-readout")}`), play: q(`[data-${P}-pv="play"]`) },
          getCtl: () => this.ctl, view: () => this.view, visible: () => !this.minimized
        });
        const press = (b, v) => b?.setAttribute("aria-pressed", String(!!v));
        root.querySelector(`.${c("pv-bar")}`)?.addEventListener("click", ev => {
          const b = ev.target.closest?.(`[data-${P}-pv]`);
          if (!b) return;
          ev.preventDefault();
          const k = b.dataset[`${P}Pv`];
          if (k === "pin") {
            this.pinned = !this.pinned;
            const a = activeControl();
            if (!this.pinned && a && a !== this.ctl) this.retarget(a); else this.render();
          } else if (k === "play") { ctl.playing = !ctl.playing; press(b, ctl.playing); }
          else if (k.startsWith("view:")) {
            const [, id, value] = k.split(":");
            const spec = views.find(v => v.id === id);
            if (!spec) return;
            const v = spec.options ? spec.options.find(o => String(o.value) === value)?.value ?? value : !this.view[id];
            this.view = { ...this.view, [id]: v };
            store.set(VIEW_KEY, this.view);
            for (const bb of root.querySelectorAll(`[data-${P}-pv^="view:${id}"]`)) press(bb, spec.options ? bb.dataset[`${P}Pv`] === `view:${id}:${v}` : v);
            this.stage?.request();
          } else {
            const spec = (def.toolbar ?? []).find(x => x.id === k);
            try { spec?.run?.(ctl, { window: this, event: ev }); } catch (err) { console.error(`${P} | preview`, err); }
          }
        }, sig);
        // The panel mirrors the sheet: a change here goes into the sheet's field of the same name, same event.
        if (panel) {
          const onField = ev => {
            if (this._syncing) return;
            const t = ev.target?.closest?.("[name]");
            if (!t || !panel.contains(t)) return;
            const name = t.getAttribute("name");
            if (def.mirror && !def.mirror(name)) return;
            ctl.setRaw(name, t.type === "checkbox" ? t.checked : t.value, ev.type);
          };
          panel.addEventListener("input", onField, sig);
          panel.addEventListener("change", onField, sig);
          // A pair's link button here works the sheet's (the sheet keeps it).
          panel.addEventListener("click", ev => {
            const b = ev.target.closest?.(`[data-${P}-link]`);
            if (!b) return;
            const src = ctl.scope?.querySelector?.(`[data-${P}-link="${cssName(b.dataset[`${P}Link`])}"]`);
            if (src) { src.setAttribute("aria-pressed", b.getAttribute("aria-pressed")); }
          }, sig);
          // The same right-click menu as the sheet (Copy, Paste, Reset to default), through the mirror.
          if (def.menu !== false) {
            const m = typeof def.menu === "object" ? def.menu : {};
            try { kit.menu.basic(panel, { enabled: m.enabled ?? (() => globalThis.game?.user?.isGM ?? true), defaultOf: m.defaultOf ?? null, rows: m.rows ?? "", labels: m.labels ?? {} }); }
            catch (err) { console.error(`${P} | preview menu`, err); }
          }
          this._wireSplit(root, sig);
          try { def.panelWired?.(panel, ctl, this); } catch (err) { console.error(`${P} | preview panel`, err); }
        }
        this._refresh();
        this.stage.request();
      }

      /** The divider between the card and the panel: drag (or arrow keys) to share the width; remembered; double-click resets. */
      _wireSplit(root, sig) {
        const split = root.querySelector(`.${c("pv-split")}`), body = root.querySelector(`.${c("pv-body")}`);
        if (!split || !body) return;
        const set = w => {
          const max = Math.max(PANEL_MIN, body.clientWidth - CARD_MIN - 24);
          const v = Math.round(Math.min(max, Math.max(PANEL_MIN, w)));
          body.style.setProperty(`--${P}-pv-panel-w`, `${v}px`);
          store.set(SPLIT_KEY, { width: v });
          this.stage?.request({ draft: true });
          return v;
        };
        let drag = null;
        split.addEventListener("pointerdown", ev => {
          if (ev.button !== 0) return;
          ev.preventDefault();
          try { split.setPointerCapture?.(ev.pointerId); } catch { /* synthetic */ }
          const panel = root.querySelector(`.${c("pv-panel")}`);
          drag = { x: ev.clientX, w: panel?.getBoundingClientRect().width ?? panelWidth(), k: (panel?.offsetWidth || 1) / (panel?.getBoundingClientRect().width || 1) };
          split.classList.add(c("pv-split-on"));
        }, sig);
        split.addEventListener("pointermove", ev => { if (drag) set((drag.w - (ev.clientX - drag.x)) * drag.k); }, sig);
        const end = () => { if (!drag) return; drag = null; split.classList.remove(c("pv-split-on")); this.stage?.request(); };
        split.addEventListener("pointerup", end, sig);
        split.addEventListener("pointercancel", end, sig);
        split.addEventListener("dblclick", ev => { ev.preventDefault(); try { localStorage.removeItem(SPLIT_KEY); } catch { /* */ } body.style.setProperty(`--${P}-pv-panel-w`, `${panelWidth()}px`); this.stage?.request(); }, sig);
        split.addEventListener("keydown", ev => {
          const d = ev.key === "ArrowLeft" ? 20 : ev.key === "ArrowRight" ? -20 : 0;
          if (!d) return;
          ev.preventDefault();
          const panel = root.querySelector(`.${c("pv-panel")}`);
          set((panel?.offsetWidth ?? panelWidth()) + d * (ev.shiftKey ? 3 : 1));
        }, sig);
      }

      /** The panel's fields from the sheet's (all but the one being typed in), and what's dimmed or disabled there. */
      _refresh() {
        const panel = this.element?.querySelector(`.${c("pv-panel")}`);
        const ctl = this.ctl;
        if (!panel || !ctl?.alive) return;
        this._syncing = true;
        try {
          const active = document.activeElement;
          for (const el of panel.querySelectorAll("[name]")) {
            const name = el.getAttribute("name");
            const src = ctl.field(name);
            if (!src) continue;
            const row = el.closest(`.${c("row")}, .form-group`) ?? el.parentElement;
            const typing = active && (el === active || el.contains(active) || (row?.contains(active) && active !== document.body));
            if (!typing) {
              kit.showValue(el, el.type === "checkbox" ? src.checked : src.value);
            }
            el.disabled = !!src.disabled;
            // Dimmed in the sheet (a row or a whole sub-group that doesn't apply): dimmed here.
            const na = !!src.closest(`.${c("na")}`);
            kit.dim(row, "sheet", na);
          }
          for (const b of panel.querySelectorAll(`[data-${P}-link]`)) {
            const src = ctl.scope?.querySelector?.(`[data-${P}-link="${cssName(b.dataset[`${P}Link`])}"]`);
            if (src) b.setAttribute("aria-pressed", src.getAttribute("aria-pressed") ?? "false");
          }
          def.panelRefresh?.(panel, ctl, this);
        } catch (err) { console.error(`${P} | preview panel`, err); }
        finally { this._syncing = false; }
        const play = this.element?.querySelector(`[data-${P}-pv="play"]`);
        play?.setAttribute("aria-pressed", String(ctl.playing));
      }
    };
    return Cls;
  }

  /** The window's content for its controller (or the empty state). */
  function content(app) {
    const ctl = app.ctl?.alive ? app.ctl : null;
    const root = document.createElement("div");
    root.className = c("pv");
    if (!ctl) {
      root.innerHTML = `<div class="${c("pv-empty")}">${icon(def.emptyIcon ?? "fa-regular fa-square fa-2x")}<p>${esc(say("empty"))}</p><p class="${c("pv-tip")}">${esc(say("emptyHint"))}</p></div>`;
      return root;
    }
    const v = app.view;
    const btn = (k, label, hint, pressed = null, ic = "", hidden = false) => `<button type="button" data-${P}-pv="${attr(k)}"${pressed === null ? "" : ` aria-pressed="${!!pressed}"`}${label ? "" : ` aria-label="${attr(hint)}"`}${hint ? ` data-tooltip="${attr(hint)}"` : ""}${hidden ? " hidden" : ""}>${icon(ic)}${esc(label ?? "")}</button>`;
    const tools = (def.toolbar ?? []).map(b => btn(b.id, b.label ?? "", b.hint ?? "", null, b.icon)).join("");
    const viewHtml = views.map(s => s.options
      ? `<span class="${c("pv-seg")}" role="group"${s.label ? ` aria-label="${attr(s.label)}"` : ""}>${s.options.map(o => btn(`view:${s.id}:${o.value}`, o.label ?? "", o.hint ?? "", String(v[s.id]) === String(o.value), o.icon)).join("")}</span>`
      : btn(`view:${s.id}`, s.label ?? "", s.hint ?? "", !!v[s.id], s.icon)).join("");
    const panel = def.panel ? (() => { try { return String(def.panel(ctl) ?? ""); } catch (err) { console.error(`${P} | preview panel`, err); return ""; } })() : "";
    const name = labelOf(ctl);
    root.innerHTML = `
      <div class="${c("pv-bar")}">
        ${tools}${btn("play", say("play"), say("playHint"), ctl.playing, "fa-solid fa-film", true)}
        ${viewHtml ? `<span class="${c("pv-sep")}"></span>${viewHtml}` : ""}
        <span class="${c("pv-follow")}">${esc(say(app.pinned ? "pinned" : "following", { name }))}</span>
        ${btn("pin", "", say(app.pinned ? "unpin" : "pin"), app.pinned, "fa-solid fa-thumbtack")}
      </div>
      <div class="${c("pv-body")}${panel ? "" : ` ${c("pv-solo")}`}"${panel ? ` style="--${P}-pv-panel-w: ${panelWidth()}px"` : ""}>
        <div class="${c("pv-cardcol")}">
          <div class="${c("pv-area")}"><div class="${c("pv-stage")}"><canvas class="${c("pv-canvas")}" tabindex="0" role="img" aria-label="${attr(say("cardLabel"))}"></canvas><svg class="${c("pv-dims")}" aria-hidden="true"></svg><div class="${c("pv-chip")}" hidden></div></div><p class="${c("pv-note")}" hidden></p></div>
          <p class="${c("pv-line")}"><span class="${c("pv-tip")}">${esc(say("tip"))}</span><span class="${c("pv-readout")}"></span><span class="${c("pv-size")}"></span></p>
        </div>
        ${panel ? `<div class="${c("pv-split")}" role="separator" aria-orientation="vertical" tabindex="0" data-tooltip="${attr(say("split"))}"></div><div class="${c("section")} ${c("pv-panel")}" data-${P}-key="pv:panel">${panel}</div>` : ""}
      </div>`;
    return root;
  }

  /** Open the window on a sheet's controller (or bring it to the front, now showing that sheet). */
  async function open(ctl = activeControl()) {
    kit.installStyles();
    const W = windowClass();
    if (!W) { console.warn(`${P} | panel kit: the preview window needs Foundry's ApplicationV2`); return null; }
    if (instance) {
      instance.retarget(ctl);
      if (instance.minimized) await instance.maximize?.();
      instance.bringToFront?.();
      if (!instance.rendered) await instance.render({ force: true });
      return instance;
    }
    const pos = store.get(POS_KEY, {});
    const position = { width: def.size?.width ?? 820, height: def.size?.height ?? 520 };
    for (const k of ["left", "top", "width", "height"]) if (Number.isFinite(pos[k])) position[k] = pos[k];
    instance = new W({
      id: def.id ?? `${P}-preview`,
      classes: [c("preview-app"), ...(def.classes ?? [])],
      window: { title: say("cardLabel"), icon: def.icon ?? "fa-solid fa-image", resizable: true },
      position
    });
    instance.retarget(ctl);
    await instance.render({ force: true });
    return instance;
  }

  return { open, windowTarget, window: () => instance, POS_KEY, VIEW_KEY };
}
