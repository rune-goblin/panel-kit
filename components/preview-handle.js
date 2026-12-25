const SNAP_PX = 6;       // how near counts for snapping, in screen pixels

/** Drag, scroll and keys on a stage's canvas, handed to the module's handle. Changes commit as each gesture ends. */
export function wireHandle(stage, { P, handle }) {
  const cv = stage.el.canvas, sig = { signal: stage.ac.signal };
  if (!cv) return;
  let drag = null;
  const chip = (res) => {
    stage.guides = res?.guides ?? null;
    stage.snapText = res?.snapText ?? "";
    if (stage.el.chip) { stage.el.chip.textContent = stage.snapText; stage.el.chip.hidden = !stage.snapText; }
  };
  cv.addEventListener("pointerdown", ev => {
    if (ev.button !== 0 || !handle.drag) return;
    const ctl = stage.getCtl(), g = stage._geom();
    if (!ctl?.alive || !g) return;
    ev.preventDefault();
    cv.focus?.({ preventScroll: true });
    try { cv.setPointerCapture?.(ev.pointerId); } catch { /* a synthetic event */ }
    const start = stage._point(g, ev);
    ctl._gesture++;
    drag = { ctl, lx: ev.clientX, ly: ev.clientY, tx: 0, ty: 0, sx: 0, sy: 0, start, state: null, id: ev.pointerId };
    try { drag.state = handle.begin?.(ctl, { where: stage.where, point: start, scale: g.d.scale, inner: g.d.inner, draw: g.d }) ?? null; }
    catch (err) { console.error(`${P} | preview handle`, err); }
    stage.dragging = true;
  }, sig);
  cv.addEventListener("pointermove", ev => {
    if (!drag || (drag.id !== undefined && ev.pointerId !== undefined && ev.pointerId !== drag.id)) return;
    const g = stage._geom();
    if (!g) return;
    const px = (ev.clientX - drag.lx) * g.kx, py = (ev.clientY - drag.ly) * g.ky;
    drag.lx = ev.clientX; drag.ly = ev.clientY;
    const dx = px / g.d.scale, dy = py / g.d.scale;
    drag.tx += dx; drag.ty += dy; drag.sx += px / g.d.inner.w; drag.sy += py / g.d.inner.h;
    const near = SNAP_PX * g.kx;
    let res = null;
    try {
      res = handle.drag(drag.ctl, {
        where: stage.where, state: drag.state, dx, dy, tx: drag.tx, ty: drag.ty, sx: drag.sx, sy: drag.sy, px, py,
        point: stage._point(g, ev), start: drag.start, scale: g.d.scale, inner: g.d.inner, draw: g.d,
        near: { px: near, scene: near / g.d.scale, x: near / g.d.inner.w, y: near / g.d.inner.h },
        snap: stage._snapOn(ev), alt: ev.altKey, shift: ev.shiftKey
      });
    } catch (err) { console.error(`${P} | preview handle`, err); }
    chip(res);
    stage.request({ draft: true });
  }, sig);
  const end = () => {
    if (!drag) return;
    const { ctl, state } = drag;
    drag = null; stage.dragging = false;
    try { handle.end?.(ctl, { where: stage.where, state }); } catch (err) { console.error(`${P} | preview handle`, err); }
    ctl._gesture = Math.max(0, ctl._gesture - 1);
    ctl.commit();
    chip(null);
    stage.request();
  };
  cv.addEventListener("pointerup", end, sig);
  cv.addEventListener("pointercancel", end, sig);
  cv.addEventListener("lostpointercapture", end, sig);
  // Scroll and keys: steps; change fires once they stop (COMMIT_MS).
  const step = (fn, info) => {
    const ctl = stage.getCtl();
    if (!fn || !ctl?.alive) return false;
    ctl._gesture++;
    let res;
    try { res = fn(ctl, { where: stage.where, draw: stage.last, ...info }); }
    catch (err) { console.error(`${P} | preview handle`, err); }
    finally { ctl._gesture = Math.max(0, ctl._gesture - 1); }
    ctl.commitSoon();
    chip(res);
    stage.request({ draft: true });
    return res !== false;
  };
  cv.addEventListener("wheel", ev => {
    const delta = ev.deltaY || ev.deltaX;
    if (!delta || (!handle.scale && !handle.turn)) return;
    ev.preventDefault();
    const dir = delta < 0 ? 1 : -1, snap = stage._snapOn(ev);
    if (ev.shiftKey) step(handle.turn, { dir, by: dir * (ev.altKey ? 1 : stage.view().snap ? 15 : 5), snap, source: "wheel" });
    else step(handle.scale, { dir, factor: dir > 0 ? 1.05 : 1 / 1.05, snap, source: "wheel" });
  }, { ...sig, passive: false });
  cv.addEventListener("keydown", ev => {
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    let done = false;
    if (move) done = step(handle.nudge, { x: move[0], y: move[1], shift: ev.shiftKey, snap: false, source: "key" });
    else if (ev.key === "+" || ev.key === "=") done = step(handle.scale, { dir: 1, factor: 1.05, snap: false, source: "key" });
    else if (ev.key === "-" || ev.key === "_") done = step(handle.scale, { dir: -1, factor: 1 / 1.05, snap: false, source: "key" });
    else if ("[]{}".includes(ev.key) && ev.key) {
      const dir = ev.key === "]" || ev.key === "}" ? 1 : -1;
      done = step(handle.turn, { dir, by: dir * (ev.shiftKey ? 15 : 1), snap: ev.shiftKey, source: "key" });
    }
    if (done) { ev.preventDefault(); ev.stopPropagation(); }
  }, sig);
}
