/**
 * Keep a sheet's scroll position. Foundry re-renders a sheet on document
 * updates and it jumps to the top. Call on every render (after the module's
 * own layout): every scroller in the window is remembered by a stable key
 * when the user scrolls it (wheel, keys, pointer, touch: a scroll within
 * 600 ms of one), any scroll the user didn't make is put back, and the
 * positions are restored after each render. One keeper per window, shared
 * by every module (and kit version) working in it.
 */
const SCROLL = "__panelKitScroll1";
const USER_MS = 600;
export function keepScroll(app, root) {
  const win = app?.element ?? root?.closest?.(".application") ?? root;
  if (!win?.querySelectorAll) return;
  const st = app?.[SCROLL] ?? win[SCROLL] ?? { saved: new Map(), userAt: -Infinity };
  if (app) app[SCROLL] = st;
  win[SCROLL] = st;
  if (!win[`${SCROLL}On`]) {
    win[`${SCROLL}On`] = true;
    const now = () => globalThis.performance?.now?.() ?? Date.now();
    const mark = () => { st.userAt = now(); };
    for (const type of ["wheel", "keydown", "pointerdown", "touchstart"]) win.addEventListener(type, mark, { capture: true, passive: true });
    win.addEventListener("scroll", ev => {
      const el = ev.target;
      if (!el?.querySelectorAll || st.restoring) return;
      const key = scrollKey(win, el);
      if (now() - st.userAt < USER_MS) st.saved.set(key, el.scrollTop);
      else if (st.saved.has(key) && Math.abs(el.scrollTop - st.saved.get(key)) > 1) el.scrollTop = st.saved.get(key);
    }, { capture: true, passive: true });
  }
  const restore = () => {
    if (!st.saved.size) return;
    st.restoring = true;
    try {
      for (const el of [win, ...win.querySelectorAll("*")]) {
        if (el.scrollHeight <= el.clientHeight) continue;
        const top = st.saved.get(scrollKey(win, el));
        if (top !== undefined && Math.abs(el.scrollTop - top) > 1) el.scrollTop = top;
      }
    } finally { st.restoring = false; }
  };
  restore();
  globalThis.requestAnimationFrame?.(restore);
}

/** A scroller's key: its path from the window (tag, first class, data-tab), so a re-rendered copy finds it again. */
function scrollKey(win, el) {
  const parts = [];
  for (let e = el; e && e !== win && parts.length < 6; e = e.parentElement) {
    parts.unshift(`${e.tagName}${e.classList?.[0] ? `.${e.classList[0]}` : ""}${e.dataset?.tab ? `[${e.dataset.tab}]` : ""}`);
  }
  return parts.join(">") || "window";
}
