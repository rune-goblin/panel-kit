import { wireHandle } from "./preview-handle.js";

// The longest side the window's card is drawn at (px), at rest and while something moves.
const FULL_MAX = 640, DRAFT_MAX = 320;
const SETTLE_MS = 150;   // after a draft, the full card this much later
const ANIM_MS = 66;      // playing: about 15 frames a second
const CHEAP_MS = 14;     // A full draw quicker than this: drags and play stay full (no draft)

/** A canvas with its marks and snap chip, which paces its own drawing. */
export function createStage({ P, c, def, raf, caf, handle, windowTarget }) {
  return class Stage {
    /**
     * where: "card" | "window". el: { canvas, box (what sizes it), svg, chip, size, readout, note, play }.
     * getCtl(): the controller shown. view(): the view switches. visible(): extra check (the window minimised).
     */
    constructor({ where, el, getCtl, view, visible = () => true, onDrawn = null }) {
      Object.assign(this, { where, el, getCtl, view, visibleExtra: visible, onDrawn });
      this.ac = new AbortController();
      this.last = null; this.guides = null; this.snapText = "";
      this.dragging = false; this.dirty = false; this.inView = true;
      this._frame = 0; this._draft = false; this._settle = 0; this._anim = 0; this._lastAnim = 0;
      this.draws = { full: 0, draft: 0 };
      this.cost = 0;   // ms a full draw takes (smoothed): drafts only when drawing is slow
      this._wireHandle();
      const wake = () => { if (this.dirty && this.shown()) this.request(); };
      // Resized (the card too, at its new width; only when its width changed, so its own height can't loop).
      let lastW = -1;
      if (globalThis.ResizeObserver && el.box) { this._ro = new ResizeObserver(() => { const w = el.box.clientWidth; if (this.where === "window") this.request({ draft: true }); else if (w !== lastW) { lastW = w; this.request(); } else wake(); }); this._ro.observe(el.box); }
      if (globalThis.IntersectionObserver && el.canvas) {
        this._io = new IntersectionObserver(ents => { this.inView = ents.some(e => e.isIntersecting); if (this.inView) wake(); });
        this._io.observe(el.canvas);
      }
    }
    destroy() {
      this.ac.abort(); this._ro?.disconnect(); this._io?.disconnect();
      caf(this._frame); caf(this._anim); clearTimeout(this._settle);
      this._frame = this._anim = 0; this.destroyed = true;
    }
    /** On the page and laid out (not in a closed tab, a collapsed section or a minimised window). */
    shown() {
      const cv = this.el.canvas;
      return !this.destroyed && !!cv?.isConnected && cv.getClientRects().length > 0 && this.visibleExtra();
    }
    /** Draw on the next frame: a draft now and the full card SETTLE_MS later (window), when asked or dragging. */
    request({ draft = false } = {}) {
      if (this.destroyed) return;
      if (!this.shown()) { this.dirty = true; return; }
      draft = this.where === "window" && (draft || this.dragging) && this.cost >= CHEAP_MS;
      this._draft = this._frame ? this._draft && draft : draft;
      if (!this._frame) this._frame = raf(() => { this._frame = 0; this.draw(null, this._draft); });
      clearTimeout(this._settle);
      if (draft) this._settle = setTimeout(() => this.request(), SETTLE_MS);
    }
    /** Draw now. `now`: an animation frame's time (playing); `draft`: at DRAFT_MAX (window). */
    draw(now = null, draft = false) {
      const ctl = this.getCtl(), cv = this.el.canvas;
      if (!ctl?.alive || !def.draw) return null;
      if (!this.shown()) { this.dirty = true; return null; }
      const box = this.el.box;
      let width, height, s = 1, display, frame;
      if (this.where === "window") {
        const aw = box.clientWidth, ah = box.clientHeight;
        if (aw < 24 || ah < 24) { this.dirty = true; return null; }
        if (this.cost < CHEAP_MS) draft = false;
        s = Math.min(1, (draft ? DRAFT_MAX : FULL_MAX) / Math.max(aw, ah));
        width = Math.max(24, Math.floor(aw * s)); height = Math.max(24, Math.floor(ah * s));
        display = { width: aw, height: ah };
        frame = Math.round(Math.max(40, Math.min(aw, ah) * 0.08) * s);
      } else {
        const aw = box.clientWidth;
        if (aw < 24) { this.dirty = true; return null; }
        width = Math.floor(Math.min(aw, def.card?.width ?? aw)); height = Math.floor(def.card?.height ?? 320);
        display = { width, height };
        frame = Math.round(def.card?.frame ?? 12);
      }
      this.dirty = false;
      // The canvas at the size asked for (a module that draws without resizing it still lands right).
      if (cv.width !== width) cv.width = width;
      if (cv.height !== height) cv.height = height;
      const t0 = globalThis.performance?.now?.() ?? Date.now();
      const playing = ctl.playing;
      const t = playing ? (now ?? globalThis.performance?.now?.() ?? Date.now()) : null;
      let r;
      try {
        r = def.draw(cv, { where: this.where, width, height, draft, now: t, playing, view: this.view(), ctl, guides: this.guides, px: 1 / s, display, frame }) ?? {};
      } catch (err) { console.error(`${P} | preview draw`, err); return null; }
      // The canvas on screen: the window scales its drawing up to the area; the card keeps it, narrowed to fit.
      const cw = cv.width || width, ch = cv.height || height;
      let dw = cw / s, dh = ch / s;
      if (this.where === "card" && dw > box.clientWidth) { const f = box.clientWidth / dw; dw *= f; dh *= f; }
      cv.style.width = `${Math.round(dw)}px`; cv.style.height = `${Math.round(dh)}px`;
      const px = dw / cw;   // display px per canvas px
      this.last = { ...r, w: cw, h: ch, px, scale: Number(r.scale) > 0 ? Number(r.scale) : 1 };
      this.draws[draft ? "draft" : "full"]++;
      if (!draft) { const ms = (globalThis.performance?.now?.() ?? Date.now()) - t0; this.cost = this.cost ? this.cost * 0.6 + ms * 0.4 : ms; }
      this._marks(r, px, dw, dh);
      const text = (el, v) => { if (el && el.textContent !== (v ?? "")) el.textContent = v ?? ""; };
      text(this.el.size, r.size);
      text(this.el.readout, r.readout);
      // The note sits over the card: showing it moves nothing below.
      if (this.el.note) { text(this.el.note, r.note); this.el.note.hidden = !r.note; }
      if (this.el.play) { this.el.play.hidden = !r.moving; this.el.play.setAttribute("aria-pressed", String(playing)); }
      this.moving = !!r.moving;
      if (this.moving && playing && !this._anim) this._anim = raf(time => this._tick(time));
      this.onDrawn?.(this.last);
      return this.last;
    }
    _marks(r, px, W, H) {
      const chip = this.el.chip;
      if (chip) { const t = this.snapText || ""; if (chip.textContent !== t) chip.textContent = t; chip.hidden = !t; }
      const svg = this.el.svg;
      if (!svg) return;
      let out = "";
      try { out = typeof r.marks === "function" ? String(r.marks({ px, W, H }) ?? "") : String(r.marks ?? ""); } catch (err) { console.error(`${P} | preview marks`, err); }
      // A string mark is in canvas pixels unless the module drew it with ctx.px / the function's px (display pixels).
      const vb = typeof r.marks === "function" || r.marksIn === "display" ? `0 0 ${Math.round(W)} ${Math.round(H)}` : `0 0 ${r.w ?? this.el.canvas.width} ${r.h ?? this.el.canvas.height}`;
      out += this._axis(r, px, W, H, typeof r.marks === "function" || r.marksIn === "display");
      svg.setAttribute("width", String(Math.round(W))); svg.setAttribute("height", String(Math.round(H)));
      svg.setAttribute("viewBox", vb);
      if (svg.innerHTML !== out) svg.innerHTML = out;
    }
    /**
     * The image's turning point (draw's `axis`, canvas pixels): a small cross where Spin and Rotation turn it;
     * off the card, an arrow at the card's edge pointing to it. In the marks' own units.
     */
    _axis(r, px, W, H, inDisplay) {
      const a = r.axis;
      if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) return "";
      const k = inDisplay ? px : 1, w = inDisplay ? W : (r.w ?? W), h = inDisplay ? H : (r.h ?? H), u = inDisplay ? 1 : 1 / px;
      const x = a.x * k, y = a.y * k, col = "#5ad1ff", sw = 1.5 * u;
      const m = 10 * u;
      if (x >= 0 && y >= 0 && x <= w && y <= h) {
        const d = 7 * u;
        return `<g class="${c("pv-axis")}" stroke="${col}" stroke-width="${sw}" fill="none"><circle cx="${x}" cy="${y}" r="${d * 0.55}" stroke="#000" stroke-width="${sw * 2.2}" opacity="0.5"/><circle cx="${x}" cy="${y}" r="${d * 0.55}"/><line x1="${x - d}" y1="${y}" x2="${x + d}" y2="${y}"/><line x1="${x}" y1="${y - d}" x2="${x}" y2="${y + d}"/></g>`;
      }
      // Off the card: an arrow on the edge, towards it.
      const cx = w / 2, cy = h / 2, dx = x - cx, dy = y - cy;
      const f = Math.min((cx - m) / Math.max(Math.abs(dx), 1e-6), (cy - m) / Math.max(Math.abs(dy), 1e-6));
      const ex = cx + dx * f, ey = cy + dy * f, ang = Math.atan2(dy, dx) * 180 / Math.PI, L = 9 * u;
      return `<g class="${c("pv-axis")} ${c("pv-axis-off")}" transform="translate(${ex} ${ey}) rotate(${ang})"><path d="M ${L} 0 L ${-L * 0.6} ${-L * 0.7} L ${-L * 0.6} ${L * 0.7} Z" fill="${col}" stroke="#000" stroke-width="${u}"/></g>`;
    }
    _tick(time) {
      this._anim = 0;
      const ctl = this.getCtl();
      if (!ctl?.alive || !this.moving || !ctl.playing || this.destroyed) return;
      // One animated card at a time: the sheet's card waits while the window shows its sheet.
      const busy = this.where === "card" && windowTarget() === ctl;
      if (!busy && this.shown() && this.inView && !this.dragging && time - this._lastAnim >= ANIM_MS) {
        this._lastAnim = time; this.draw(time, true); return;
      }
      if (busy || !this.shown()) { this.dirty = true; return; }   // resumes on the next request (shown, or an edit)
      this._anim = raf(t => this._tick(t));
    }

    /**
     * The card as a handle. Each pointer move is measured in the same space as the pointer: the canvas's box on
     * screen (getBoundingClientRect, which includes any CSS zoom or transform: Foundry's interface scale, a scaled
     * window) and the latest drawing, read at that move, not at the start (a draft redraw changes the drawing's
     * size mid-drag).
     */
    _geom() {
      const d = this.last, cv = this.el.canvas;
      if (!d?.inner) return null;
      const rect = cv.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return { d, rect, kx: cv.width / rect.width, ky: cv.height / rect.height };
    }
    _point(g, ev) {
      const x = (ev.clientX - g.rect.left) * g.kx - (g.d.inner.x + g.d.inner.w / 2);
      const y = (ev.clientY - g.rect.top) * g.ky - (g.d.inner.y + g.d.inner.h / 2);
      return { x: x / g.d.scale, y: y / g.d.scale, sx: x / g.d.inner.w, sy: y / g.d.inner.h, px: x, py: y };
    }
    _snapOn(ev) { return !!this.view().snap && !ev.altKey; }
    _wireHandle() { wireHandle(this, { P, handle }); }
  }
}
