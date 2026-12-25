import { onResize, onVisible } from "./observe.js";
import { wireHandle } from "./preview-handle.js";
import { showMarks } from "./preview-marks.js";

const SETTLE_MS = 150;   // after a draft, the full card this much later
const ANIM_MS = 66;      // playing: about 15 frames a second
const CHEAP_MS = 14;     // a full draw quicker than this: drags and play stay full (no draft)

const setText = (el, text = "") => { if (el && el.textContent !== (text ?? "")) el.textContent = text ?? ""; };

/** A canvas with its marks and snap chip, which paces its own drawing. */
export class Stage {
  last = null;
  dragging = false;
  #parts;
  #ending = new AbortController();
  #guides = null;
  #dirty = false;   // a draw asked for while out of sight
  #inView = true;
  #moving = false;
  #frame = 0;
  #draft = false;
  #settle = 0;
  #anim = 0;
  #lastAnim = 0;
  #cost = 0;        // ms a full draw takes (smoothed): drafts only when drawing is slow

  /**
   * parts: { draw, handle, attempt, c, raf, caf }.
   * frame: cardFrame(…) or windowFrame. el: { canvas, box (what sizes it), svg, chip, size, readout, note, play }.
   * getCtl(): the controller shown. view(): the view switches. visible(): extra check (the window minimised).
   * yields(): it stops playing for now, until its next request.
   */
  constructor(parts, { frame, el, getCtl, view, visible = () => true, yields = () => false }) {
    this.#parts = parts;
    Object.assign(this, { frame, el, getCtl, view, visible, yields });
    wireHandle(this, parts);
    this.#watchSize();
    onVisible(el.canvas, inView => { this.#inView = inView; if (inView) this.#wake(); }, this.signal);
  }

  get where() { return this.frame.where; }
  get signal() { return this.#ending.signal; }
  destroy() {
    this.#ending.abort();
    this.#parts.caf(this.#frame);
    this.#parts.caf(this.#anim);
    clearTimeout(this.#settle);
  }

  #watchSize() {
    const { box } = this.el;
    let size = null;
    onResize(box, () => {
      if (this.frame.sizeOf(box) === size) return this.#wake();
      size = this.frame.sizeOf(box);
      this.request({ draft: true });
    }, this.signal);
  }
  #wake() { if (this.#dirty && this.shown()) this.request(); }

  /** On the page and laid out (not in a closed tab, a collapsed section or a minimised window). */
  shown() {
    const { canvas } = this.el;
    return !this.signal.aborted && !!canvas?.isConnected && canvas.getClientRects().length > 0 && this.visible();
  }

  /** Draw on the next frame: a draft now and the full card SETTLE_MS later (window), when asked or dragging. */
  request({ draft = false } = {}) {
    if (!this.shown()) { this.#dirty = true; return; }
    const rough = this.#isSlow() && (draft || this.dragging);
    this.#draft = rough && (!this.#frame || this.#draft);
    this.#frame ||= this.#parts.raf(() => { this.#frame = 0; this.draw(null, this.#draft); });
    clearTimeout(this.#settle);
    if (rough) this.#settle = setTimeout(() => this.request(), SETTLE_MS);
  }
  #isSlow() { return this.frame.drafts && this.#cost >= CHEAP_MS; }

  /** Draw now. `now`: an animation frame's time (playing); `draft`: at DRAFT_MAX (window). */
  draw(now = null, draft = false) {
    const ctl = this.getCtl();
    if (!ctl?.alive || !this.#parts.draw) return null;
    const size = this.shown() ? this.frame.measure(this.el.box, draft && (this.#isSlow() || !this.frame.drafts)) : null;
    this.#dirty = !size;
    const started = performance.now(), result = size && this.#paint(ctl, size, now);
    if (!result) return null;
    this.#layOut(result, size);
    if (!size.draft) this.#noteCost(performance.now() - started);
    this.#describe(result, ctl);
    this.#moving = !!result.moving;
    if (this.#plays()) this.#animate();
    return this.last;
  }

  #paint(ctl, { width, height, scale, display, frame, draft }, now) {
    const { canvas } = this.el, { playing } = ctl;
    // The canvas at the size asked for (a module that draws without resizing it still lands right).
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const time = playing ? now ?? performance.now() : null;
    const ask = { where: this.where, width, height, draft, now: time, playing, ctl, guides: this.#guides, px: 1 / scale, display, frame };
    return this.#parts.attempt(" draw", () => this.#parts.draw(canvas, { ...ask, view: this.view() }) ?? {}, null);
  }

  #layOut(result, size) {
    const { canvas, box, svg } = this.el;
    const w = canvas.width || size.width, h = canvas.height || size.height;
    const px = this.frame.onScreen(box, w, size.scale);
    const width = w * px, height = h * px;
    canvas.style.width = `${Math.round(width)}px`;
    canvas.style.height = `${Math.round(height)}px`;
    this.last = { ...result, w, h, px, scale: Number(result.scale) > 0 ? Number(result.scale) : 1 };
    if (svg) showMarks(svg, result, { canvas, px, width, height }, this.#parts);
  }
  #noteCost(ms) { this.#cost = this.#cost ? this.#cost * 0.6 + ms * 0.4 : ms; }

  #describe({ size, readout, note, moving }, ctl) {
    const { el } = this;
    setText(el.size, size);
    setText(el.readout, readout);
    setText(el.note, note);
    if (el.note) el.note.hidden = !note;
    if (!el.play) return;
    el.play.hidden = !moving;
    el.play.setAttribute("aria-pressed", String(ctl.playing));
  }

  #animate() { this.#anim ||= this.#parts.raf(time => this.#tick(time)); }
  #tick(time) {
    this.#anim = 0;
    if (!this.#plays()) return;
    if (this.#waits()) { this.#dirty = true; return; }
    if (!this.#isDue(time)) { this.#animate(); return; }
    this.#lastAnim = time;
    this.draw(time, true);
  }
  #plays() {
    const ctl = this.getCtl();
    return this.#moving && !!ctl?.alive && ctl.playing;
  }
  #waits() { return !this.shown() || this.yields(); }
  #isDue(time) { return this.#inView && !this.dragging && time - this.#lastAnim >= ANIM_MS; }

  /**
   * The card as a handle. Each pointer move is measured in the same space as the pointer: the canvas's box on
   * screen (getBoundingClientRect, which includes any CSS zoom or transform: Foundry's interface scale, a scaled
   * window) and the latest drawing, read afresh at each move because a draft redraw changes the drawing's size.
   */
  geometry() {
    const { canvas } = this.el;
    if (!this.last?.inner) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return { drawn: this.last, rect, kx: canvas.width / rect.width, ky: canvas.height / rect.height };
  }
  /** Snapping is on and Alt isn't held. */
  snaps(ev) { return !!this.view().snap && !ev.altKey; }
  /** What the handle returned: its guides for the next draw, and the chip's words. */
  showSnap(result) {
    this.#guides = result?.guides ?? null;
    const { chip } = this.el, text = result?.snapText ?? "";
    if (chip) { chip.textContent = text; chip.hidden = !text; }
  }
}
