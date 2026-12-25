import { once } from "./once.js";
import { elementOf } from "./window.js";

const SCROLL = "__panelKitScroll1";
const USER_MS = 600;   // a scroll this soon after a wheel, key, pointer or touch is the user's
const USER_EVENTS = ["wheel", "keydown", "pointerdown", "touchstart"];
const PASSIVE = { capture: true, passive: true };
const PATH_STEPS = 6;

const moved = (el, top) => top !== undefined && Math.abs(el.scrollTop - top) > 1;

/** A scroller's key: its path from the window (tag, first class, data-tab), so a re-rendered copy finds it again. */
function scrollKey(win, el) {
  const parts = [];
  for (let e = el; e && e !== win && parts.length < PATH_STEPS; e = e.parentElement) parts.unshift(stepOf(e));
  return parts.join(">") || "window";
}
function stepOf(el) {
  const name = el.classList[0], tab = el.dataset.tab;
  return `${el.tagName}${name ? `.${name}` : ""}${tab ? `[${tab}]` : ""}`;
}

/**
 * Keep a sheet's scroll position. Foundry re-renders a sheet on document
 * updates and it jumps to the top. Call on every render (after the module's
 * own layout): every scroller in the window is remembered by a stable key
 * when the user scrolls it, any scroll the user didn't make is put back, and
 * the positions are restored after each render. One keeper per window, shared
 * by every module (and kit version) working in it.
 */
export function keepScroll(app, root) {
  const win = elementOf(app) ?? root?.closest?.(".application") ?? root;
  if (!win) return;
  const state = app?.[SCROLL] ?? win[SCROLL] ?? { saved: new Map(), userAt: -Infinity };
  if (app) app[SCROLL] = state;
  win[SCROLL] = state;
  watch(win, state);
  restore(win, state);
  requestAnimationFrame(() => restore(win, state));
}

function watch(win, state) {
  if (!once(win, `${SCROLL}On`)) return;
  for (const type of USER_EVENTS) win.addEventListener(type, () => { state.userAt = performance.now(); }, PASSIVE);
  win.addEventListener("scroll", ({ target: el }) => {
    if (state.restoring) return;
    const key = scrollKey(win, el), top = state.saved.get(key);
    if (performance.now() - state.userAt < USER_MS) state.saved.set(key, el.scrollTop);
    else if (moved(el, top)) el.scrollTop = top;
  }, PASSIVE);
}

function restore(win, state) {
  if (!state.saved.size) return;
  state.restoring = true;
  for (const el of [win, ...win.querySelectorAll("*")]) {
    if (el.scrollHeight <= el.clientHeight) continue;
    const top = state.saved.get(scrollKey(win, el));
    if (moved(el, top)) el.scrollTop = top;
  }
  state.restoring = false;
}
