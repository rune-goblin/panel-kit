const SNAP_PX = 6;       // how near counts for snapping, in screen pixels
const ZOOM = 1.05;

/** A pointer's place, from the middle of the subject: in scene units (x, y), shares of it (sx, sy) and canvas pixels (px, py). */
function pointAt({ drawn: { inner, scale }, rect, kx, ky }, ev) {
  const px = (ev.clientX - rect.left) * kx - (inner.x + inner.w / 2);
  const py = (ev.clientY - rect.top) * ky - (inner.y + inner.h / 2);
  return { x: px / scale, y: py / scale, sx: px / inner.w, sy: py / inner.h, px, py };
}

/** One drag, from pointer down to its end. */
class Drag {
  #moved = { tx: 0, ty: 0, sx: 0, sy: 0 };

  constructor(stage, env, { ctl, geometry, ev }) {
    Object.assign(this, { stage, env, ctl, id: ev.pointerId, from: ev, start: pointAt(geometry, ev) });
    const { drawn } = geometry;
    ctl.beginGesture();
    stage.dragging = true;
    this.state = this.#ask("begin", { point: this.start, scale: drawn.scale, inner: drawn.inner, draw: drawn }) ?? null;
  }

  move(ev) {
    const { stage } = this, geometry = stage.geometry();
    if (!geometry) return;
    const { drawn, kx, ky } = geometry, { inner, scale } = drawn, near = SNAP_PX * kx;
    const step = this.#step(ev, geometry);
    stage.showSnap(this.#ask("drag", {
      state: this.state, ...step, ...this.#moved,
      point: pointAt(geometry, ev), start: this.start, scale, inner, draw: drawn,
      near: { px: near, scene: near / scale, x: near / inner.w, y: near / inner.h },
      snap: stage.snaps(ev), alt: ev.altKey, shift: ev.shiftKey
    }));
    stage.request({ draft: true });
  }
  #step(ev, { drawn: { inner, scale }, kx, ky }) {
    const px = (ev.clientX - this.from.clientX) * kx, py = (ev.clientY - this.from.clientY) * ky;
    const dx = px / scale, dy = py / scale, { tx, ty, sx, sy } = this.#moved;
    this.from = ev;
    this.#moved = { tx: tx + dx, ty: ty + dy, sx: sx + px / inner.w, sy: sy + py / inner.h };
    return { dx, dy, px, py };
  }

  end() {
    const { stage, ctl, state } = this;
    stage.dragging = false;
    this.#ask("end", { state });
    ctl.endGesture();
    ctl.commit();
    stage.showSnap(null);
    stage.request();
  }

  #ask(what, info) {
    const { env: { handle, attempt }, ctl, stage } = this;
    return attempt(" handle", () => handle[what]?.(ctl, { where: stage.where, ...info }), null);
  }
}

function wireDrag(stage, env) {
  const { canvas } = stage.el, { signal } = stage;
  let drag = null;
  const end = () => { const ended = drag; drag = null; ended?.end(); };
  canvas.addEventListener("pointerdown", ev => {
    if (ev.button !== 0 || !env.handle.drag) return;
    const ctl = stage.getCtl(), geometry = stage.geometry();
    if (!ctl?.alive || !geometry) return;
    ev.preventDefault();
    end();
    canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(ev.pointerId); } catch { /* a synthetic event */ }
    drag = new Drag(stage, env, { ctl, geometry, ev });
  }, { signal });
  canvas.addEventListener("pointermove", ev => { if (drag && ev.pointerId === drag.id) drag.move(ev); }, { signal });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, end, { signal });
  // A redraw of the sheet takes the canvas away mid-drag, and no pointerup follows.
  signal.addEventListener("abort", end);
}

const nudge = (x, y) => ev => ["nudge", { x, y, shift: ev.shiftKey, snap: false }];
const zoom = dir => () => ["scale", { dir, factor: ZOOM ** dir, snap: false }];
const rotate = dir => ev => ["turn", { dir, by: dir * (ev.shiftKey ? 15 : 1), snap: ev.shiftKey }];
const KEYS = {
  ArrowLeft: nudge(-1, 0), ArrowRight: nudge(1, 0), ArrowUp: nudge(0, -1), ArrowDown: nudge(0, 1),
  "+": zoom(1), "=": zoom(1), "-": zoom(-1), _: zoom(-1),
  "]": rotate(1), "}": rotate(1), "[": rotate(-1), "{": rotate(-1)
};

/** A scroll scales; with Shift it turns, by 1° with Alt, else by the snap's 15° or 5°. */
function scrollStep(ev, dir, stage) {
  const snap = stage.snaps(ev);
  if (!ev.shiftKey) return ["scale", { dir, factor: ZOOM ** dir, snap }];
  const degrees = stage.view().snap ? 15 : 5;
  return ["turn", { dir, by: dir * (ev.altKey ? 1 : degrees), snap }];
}

/** Scroll and keys: steps; change fires once they stop. */
function wireSteps(stage, { handle, attempt }) {
  const { canvas } = stage.el, { signal } = stage;
  /** False when the handle has no such step, or refuses it. */
  function step([what, info], source) {
    const ctl = stage.getCtl();
    if (!handle[what] || !ctl?.alive) return false;
    ctl.beginGesture();
    const result = attempt(" handle", () => handle[what](ctl, { where: stage.where, draw: stage.last, ...info, source }));
    ctl.endGesture();
    ctl.commitSoon();
    stage.showSnap(result);
    stage.request({ draft: true });
    return result !== false;
  }
  canvas.addEventListener("wheel", ev => {
    const delta = ev.deltaY || ev.deltaX;
    if (!delta || !(handle.scale || handle.turn)) return;
    ev.preventDefault();
    step(scrollStep(ev, delta < 0 ? 1 : -1, stage), "wheel");
  }, { signal, passive: false });
  canvas.addEventListener("keydown", ev => {
    const taken = KEYS[ev.key] && step(KEYS[ev.key](ev), "key");
    if (taken) { ev.preventDefault(); ev.stopPropagation(); }
  }, { signal });
}

/** Drag, scroll and keys on a stage's canvas, handed to the module's handle. Changes commit as each gesture ends. */
export function wireHandle(stage, env) {
  if (!stage.el.canvas) return;
  wireDrag(stage, env);
  wireSteps(stage, env);
}
