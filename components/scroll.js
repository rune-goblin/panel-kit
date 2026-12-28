import { isFoundrysMove } from "./events.js";
import { once } from "./once.js";
import { elementOf } from "./window.js";

const SCROLL = "__panelKitScroll1";
const WHEEL = "__panelKitWheel1";
const USER_MS = 600;   // a scroll this soon after a wheel, key, pointer or touch is the user's
const USER_EVENTS = ["wheel", "keydown", "pointerdown", "touchstart"];
const RELEASE_EVENTS = ["pointerup", "pointercancel", "pointermove"];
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

/** The wheel over a slider scrolls the page. Foundry listens on the browser window and would step the slider instead. */
export function wheelScrolls(el) {
  if (!once(el, WHEEL)) return;
  el.addEventListener("wheel", ev => { if (ev.target.matches?.('input[type="range"]')) ev.stopPropagation(); }, { passive: true });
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
  wheelScrolls(win);
  restore(win, state);
  requestAnimationFrame(() => restore(win, state));
}

/** A dragged scroll bar sends no pointer moves, so a pressed pointer is the user's until its release, or a move with no button down. */
function holdUntilRelease(win, state) {
  state.held?.abort();
  const held = state.held = new AbortController();
  const release = ev => {
    if (isFoundrysMove(ev) || (ev.type === "pointermove" && ev.buttons)) return;
    state.userAt = performance.now();
    state.held = null;
    held.abort();
  };
  for (const type of RELEASE_EVENTS) win.ownerDocument.addEventListener(type, release, { ...PASSIVE, signal: held.signal });
}

const isUsers = state => !!state.held || performance.now() - state.userAt < USER_MS;

function watch(win, state) {
  if (!once(win, `${SCROLL}On`)) return;
  for (const type of USER_EVENTS) win.addEventListener(type, () => { state.userAt = performance.now(); }, PASSIVE);
  win.addEventListener("pointerdown", () => holdUntilRelease(win, state), PASSIVE);
  win.addEventListener("scroll", ({ target: el }) => {
    if (state.restoring) return;
    const key = scrollKey(win, el), top = state.saved.get(key);
    if (isUsers(state)) state.saved.set(key, el.scrollTop);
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
