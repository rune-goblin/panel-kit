const SLIDES = "__panelSlides1";
const SCROLL = "__panelKitScroll1";   // keepScroll's state, in scroll.js
const MS = 150;
const MAX_TRAVEL = 32;   // px: a sub-group or a section travels no further than a row does
const HIDES = ["hidden", "data-panel-hide"];
const TRIGGERS = ["input", "change", "click", "keydown"];
const SAME_EDIT_MS = 50;
const TRIGGER_MS = 300;   // a row that shows or hides this soon after an edit answers that edit
const FLAT = new Set(["none", "contents", "inline"]);
const EASE = "ease-out";

/** @typedef {{ anims: Animation[], display: string, closing: boolean }} Slide */
/** An element as it stands open. @typedef {{ el: HTMLElement, display: string, top: number, bottom: number, height: number, marginBottom: string, opacity: string }} Size */
/** A block: its height, the gaps that close with it (all given up by the row before it), and how far it travels. @typedef {{ height: number, gaps: number, travel: number }} Room */
/** @type {WeakMap<HTMLElement, Slide>} */
const running = new WeakMap();

const px = (/** @type {string} */ text) => parseFloat(text) || 0;
const isStill = (/** @type {Window | null} */ view) => !!view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const isHidden = (/** @type {Element} */ el) => HIDES.some(name => el.hasAttribute(name));
const isShown = (/** @type {Element} */ el) => !isHidden(el) && getComputedStyle(el).display !== "none";
/** @param {Element} el */
function shownBefore(el) {
  for (let at = el.previousElementSibling; at; at = at.previousElementSibling) if (isShown(at)) return /** @type {HTMLElement} */ (at);
  return null;
}
const gapOf = (/** @type {HTMLElement} */ el) => (el.parentElement ? px(getComputedStyle(el.parentElement).rowGap) : 0);

/** @param {HTMLElement} el @returns {Size | null} */
function sizeOf(el) {
  const style = getComputedStyle(el), { top, bottom, height } = el.getBoundingClientRect();
  if (FLAT.has(style.display) || !height) return null;
  return { el, display: style.display, top, bottom, height, marginBottom: style.marginBottom, opacity: style.opacity };
}

/** Shut and open, as shares of the way. `lift`: how far above its place the block stands. @param {Room} room */
const stopsOf = ({ travel }) => [{ share: 0, lift: travel }, { share: 1, lift: 0 }];

/**
 * The element shut and open. Its block has a mask that grows from nothing to the block's height, letting what follows down
 * all the way, while the block inside comes down one row and fades in. The element keeps its size: a margin gives up the
 * room it takes, a shift keeps it where it stands in its block, less the lift, and a clip is its part of the mask.
 * @param {Size} size @param {number} at how far down its block it stands @param {number} above the room that the elements before it give up, and the gaps
 * @param {Room} room @returns {Keyframe[]}
 */
const framesOf = ({ height, marginBottom, opacity }, at, above, room) => stopsOf(room).map(({ share, lift }) => ({
  opacity: share ? opacity : 0,
  marginBottom: share ? marginBottom : `${-height}px`,
  translate: `0px ${above * (1 - share) - lift}px`,
  clipPath: `inset(${lift - at}px -100vmax ${height + at - lift - share * room.height}px -100vmax)`
}));

/**
 * The gaps that a container puts in and after the block close with it. A grid's row cannot be less than nothing, so a margin
 * of an element's own would leave its gap: the row before the block gives them all up, on top of what else moves that row.
 * @param {Room} room @returns {Keyframe[]}
 */
const gapFrames = room => stopsOf(room).map(({ share }) => ({ marginBottom: `${-room.gaps * (1 - share)}px`, composite: /** @type {const} */ ("add") }));

/** Rows that open or close side by side move as one block. @param {Size[]} sizes in the page's order @returns {Size[][]} */
function blocksOf(sizes) {
  /** @type {Size[][]} */
  const blocks = [];
  for (const size of sizes) {
    const last = blocks.at(-1)?.at(-1);
    if (last && isNext(last.el, size.el)) blocks.at(-1)?.push(size); else blocks.push([size]);
  }
  return blocks;
}
/** @param {HTMLElement} el @param {HTMLElement} next */
function isNext(el, next) {
  for (let at = el.nextElementSibling; at; at = at.nextElementSibling) {
    if (at === next) return true;
    if (isShown(at)) return false;
  }
  return false;
}

/** @param {Size} size @param {Keyframe[]} frames @param {{ el: HTMLElement, frames: Keyframe[] } | null} gaps @param {boolean} closing */
function start({ el, display }, frames, gaps, closing) {
  const timing = { duration: MS, easing: EASE }, way = (/** @type {Keyframe[]} */ given) => (closing ? given.toReversed() : given);
  const anims = [el.animate(way(frames), timing), ...(gaps ? [gaps.el.animate(way(gaps.frames), timing)] : [])];
  const slide = { anims, display, closing };
  running.set(el, slide);
  const done = () => {
    if (running.get(el) !== slide) return;
    running.delete(el);
    el.style.removeProperty("display");
    if (!el.getAttribute("style")) el.removeAttribute("style");
  };
  anims[0].addEventListener("finish", done);
  anims[0].addEventListener("cancel", done);
  return anims[0];
}

/** A slide under way turns round where it is. A hidden element is shown for as long as it closes. @param {HTMLElement} el @param {Slide} slide @param {boolean} closing */
function turn(el, slide, closing) {
  if (closing) el.style.setProperty("display", slide.display, "important");
  if (slide.closing !== closing) for (const anim of slide.anims) anim.reverse();
  slide.closing = closing;
  return slide.anims[0];
}

/** The elements as they stand open: a hidden one is measured with its hide lifted for the moment. @param {HTMLElement[]} els @returns {Size[]} */
function measure(els) {
  const held = els.map(el => HIDES.filter(name => el.hasAttribute(name)).map(name => /** @type {[string, string]} */ ([name, el.getAttribute(name) ?? ""])));
  els.forEach((el, i) => { for (const [name] of held[i]) el.removeAttribute(name); });
  const sizes = els.map(sizeOf);
  els.forEach((el, i) => { for (const [name, value] of held[i]) el.setAttribute(name, value); });
  return sizes.filter(size => !!size);
}

/** @param {HTMLElement[]} els each newly shown or newly hidden, in the page's order @param {boolean} closing @returns {[HTMLElement, Animation][]} */
function slide(els, closing) {
  /** @type {[HTMLElement, Animation][]} */
  const slid = [];
  for (const el of els) { const under = running.get(el); if (under) slid.push([el, turn(el, under, closing)]); }
  const sizes = measure(els.filter(el => !running.has(el)));
  if (closing) for (const { el, display } of sizes) el.style.setProperty("display", display, "important");
  for (const block of blocksOf(sizes)) {
    const top = block[0].top, before = shownBefore(block[0].el), gaps = before ? gapOf(block[0].el) * block.length : 0;
    const room = { height: block[block.length - 1].bottom - top, gaps, travel: Math.min(MAX_TRAVEL, ...block.map(({ height }) => height)) };
    let given = gaps;
    block.forEach((size, i) => {
      const frames = framesOf(size, size.top - top, given, room);
      slid.push([size.el, start(size, frames, i === 0 && before && gaps ? { el: before, frames: gapFrames(room) } : null, closing)]);
      given += size.height;
    });
  }
  return slid;
}

/** @param {HTMLElement} el */
function scrollerOf(el) {
  for (let at = el.parentElement; at; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return null;
}

/** The control that the user changed stays where it was at the edit while rows above it open and close: its scroller makes up the difference. @param {HTMLElement} trigger @param {number} top @param {Animation[]} anims */
function holdStill(trigger, top, anims) {
  const view = trigger.ownerDocument.defaultView;
  let sliding = true;
  const settle = () => {
    const moved = trigger.getBoundingClientRect().top - top, scroller = Math.abs(moved) >= 0.5 ? scrollerOf(trigger) : null;
    if (!scroller) return;
    // keepScroll puts back a scroll that the user did not make.
    const keeper = /** @type {any} */ (scroller.closest(".application"))?.[SCROLL];
    if (keeper) keeper.userAt = performance.now();
    scroller.scrollTop += moved;
  };
  const tick = () => { settle(); if (sliding) view?.requestAnimationFrame(tick); };
  Promise.allSettled(anims.map(anim => anim.finished)).then(() => { sliding = false; settle(); });
  tick();
}

/** A window that sizes itself to its content takes the height it has now, for Foundry to keep. @param {HTMLElement} win @param {any} app */
function keepHeight(win, app) {
  if (app?.position?.height !== "auto") return;
  try { app.setPosition({ height: win.offsetHeight }); } catch { /* the window is closing */ }
}

/** What each element was before these changes. @param {MutationRecord[]} records @returns {Map<HTMLElement, boolean>} */
function hiddenBefore(records) {
  /** @type {Map<HTMLElement, Map<string, boolean>>} */
  const firsts = new Map();
  for (const { type, target, attributeName, oldValue } of records) {
    if (type !== "attributes" || !attributeName) continue;
    const el = /** @type {HTMLElement} */ (target), seen = firsts.get(el) ?? new Map();
    if (!seen.has(attributeName)) seen.set(attributeName, oldValue !== null);
    firsts.set(el, seen);
  }
  return new Map([...firsts].map(([el, seen]) => [el, HIDES.some(name => seen.get(name) ?? el.hasAttribute(name))]));
}

/**
 * Rows and sections of a window slide open and closed as they are shown and hidden (the `hidden` attribute, or a hide of the
 * window host): in 150 ms a mask grows to the height of what is shown, which comes down one row inside it as it fades in;
 * what is hidden goes the same way back. One watcher per window, shared by
 * every module (and kit version) working in it. `rest()`: what changes before the next frame is a redraw, and stays still.
 * The window keeps the height it has when a slide starts, and its content scrolls: `app` is the window to hold.
 * @param {HTMLElement | null | undefined} win @param {any} [app] @returns {{ rest(): void }}
 */
export function watchSlides(win, app) {
  const kept = /** @type {any} */ (win)?.[SLIDES];
  if (kept) return kept;
  const view = win?.ownerDocument.defaultView;
  if (!win || !view?.MutationObserver || typeof win.animate !== "function") return { rest() {} };
  let resting = 0;
  /** @type {{ el: HTMLElement, at: number, top: number } | null} */
  let edited = null;
  for (const type of TRIGGERS) {
    win.addEventListener(type, ev => {
      const el = /** @type {HTMLElement} */ (ev.target), at = view.performance.now();
      // A click's input and change follow it at once, after its own listeners may have moved the control.
      if (edited?.el === el && at - edited.at < SAME_EDIT_MS) return;
      edited = { el, at, top: el.getBoundingClientRect?.().top ?? 0 };
    }, { capture: true, passive: true });
  }

  const observer = new view.MutationObserver(records => {
    if (resting || isStill(view)) return;
    const added = records.flatMap(({ addedNodes }) => [...addedNodes]);
    /** @type {HTMLElement[][]} */
    const [shown, hidden] = [[], []];
    for (const [el, was] of hiddenBefore(records)) {
      const now = isHidden(el);
      if (was === now || el.matches("input, select, textarea, button") || added.some(node => node.contains(el))) continue;
      (now ? hidden : shown).push(el);
    }
    const inOrder = (/** @type {HTMLElement[]} */ els) => els.sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
    const slid = [...slide(inOrder(shown), false), ...slide(inOrder(hidden), true)];
    observer.takeRecords();
    if (slid.length) keepHeight(win, app);
    const trigger = edited && view.performance.now() - edited.at < TRIGGER_MS && edited.el.isConnected ? edited : null;
    if (slid.length && trigger && !slid.some(([el]) => el.contains(trigger.el))) holdStill(trigger.el, trigger.top, slid.map(([, anim]) => anim));
  });
  observer.observe(win, { subtree: true, childList: true, attributes: true, attributeFilter: HIDES, attributeOldValue: true });

  const slides = {
    rest() {
      resting++;
      view.requestAnimationFrame(() => { resting--; });
    }
  };
  /** @type {any} */ (win)[SLIDES] = slides;
  return slides;
}
