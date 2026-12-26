import { followTheme } from "./theme.js";

const SOLID = 0.9;   // a background at least this opaque hides what scrolls behind it

/** "rgb(r, g, b)" / "rgba(r, g, b, a)" → its alpha (1 when none). */
function alphaOf(colour) {
  const parts = /rgba?\(([^)]+)\)/.exec(colour)?.[1].split(/[ ,/]+/).filter(Boolean) ?? [];
  if (!parts.length) return 0;
  return parts.length >= 4 ? Number(parts[3]) : 1;
}

/** The parts of a window that stay in view while the rest scrolls. */
export function createPins({ P, c }) {
  const windowOf = root => root?.closest?.(".application") ?? root;

  /**
   * The scroller's (.window-content's) padding, in whole pixels, for the pinned
   * parts to reach over: a sticky box stops at the scroller's content edge, so
   * without this the content shows through the padding above the top block
   * and below the footer. Read from the scroller itself, not the block's parent.
   */
  function measurePadding(win) {
    const content = win.querySelector(".window-content");
    if (!content) return;
    const { paddingTop, paddingBottom, paddingLeft } = getComputedStyle(content);
    for (const [side, padding] of [["top", paddingTop], ["bottom", paddingBottom], ["x", paddingLeft]]) {
      win.style.setProperty(`--${P}-pad-${side}`, `${Math.round(parseFloat(padding) || 0)}px`);
    }
  }
  function matchWindowBg(win) {
    const { backgroundColor, backgroundImage } = getComputedStyle(win);
    const solid = alphaOf(backgroundColor) >= SOLID;
    const image = !solid && /url\(/.test(backgroundImage) ? backgroundImage : "";   // the light theme's parchment
    const colour = solid ? backgroundColor : image && "transparent";
    win.style.setProperty(`--${P}-window-image`, image);
    for (const part of ["window", "footer"]) win.style.setProperty(`--${P}-${part}-bg`, colour);
  }
  function pin(win, className) {
    win.classList.add(className);
    measurePadding(win);
    followTheme(win, `_${P}WindowBg`, matchWindowBg);
  }

  /**
   * The window's footer (submit button and its switches) stays at the
   * bottom of the window while the rest scrolls under it. It takes the
   * window's own background when that's solid enough to hide what scrolls
   * behind it.
   */
  function pinFooter(root) {
    const win = windowOf(root);
    if (win) pin(win, c("pinned-footer"));
  }

  /**
   * The counterpart to pinFooter: `elements` (in that order) go into one
   * sticky block, first in the form, that stays at the top while the rest
   * scrolls under it (Penumbra: Light type, Name, Preset and the tab bar;
   * Slow Doors: Name, Wall Coordinates, Levels). One block, not several
   * sticky boxes (they moved a pixel against each other). The tab bar can go
   * in: Foundry re-renders it in place, so it stays there.
   * Call it on every render with the current elements: anything else left in
   * the block (a stale copy from an earlier render) is removed. No elements:
   * the block's contents go back where it was, and it's removed.
   * The block reaches over the scroller's (.window-content's) top and side
   * padding, in whole pixels, so nothing shows through above it; the
   * scroller keeps its scroll bar's room (scrollbar-gutter: stable), so
   * nothing jumps when a scroll bar appears.
   */
  function pinTop(root, elements = []) {
    const win = windowOf(root);
    if (!win) return null;
    const content = win.querySelector(".window-content") ?? root;
    const host = content.querySelector(":scope > form") ?? content;
    const block = host.querySelector(`:scope > .${c("pin-top")}`), pinned = [...(elements ?? [])].filter(Boolean);
    if (!pinned.length) return unpinTop(win, block);
    const top = block ?? Object.assign(document.createElement("div"), { className: c("pin-top") });
    if (host.firstElementChild !== top) host.prepend(top);
    fill(top, pinned);
    pin(win, c("pinned-top"));
    return top;
  }
  function unpinTop(win, block) {
    block?.replaceWith(...block.children);
    win.classList.remove(c("pinned-top"));
    return null;
  }
  /** Moves only what is out of place: a moved element loses its focus and scroll. */
  function fill(block, elements) {
    elements.forEach((el, i) => { if (block.children[i] !== el) block.insertBefore(el, block.children[i] ?? null); });
    for (const child of [...block.children]) if (!elements.includes(child)) child.remove();
  }

  return { pinFooter, pinTop };
}
