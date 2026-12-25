import { titleOf } from "./text.js";

export function createSheet(k) {
  const { P, c, headerSelector, addHelp, isCollapsed, makeCollapsible } = k;
  /**
   * Our row labels take the colour of Foundry's own field labels in the same
   * window (off-white in the dark theme), whatever the theme says it is.
   */
  function matchLabelColour(win, section) {
    try {
      const core = win?.querySelector?.(`.form-group > label:not(.${c("label")})`);
      const colour = core && globalThis.getComputedStyle ? getComputedStyle(core).color : "";
      if (colour) section.style.setProperty(`--${P}-label-colour`, colour);
    } catch { /* no window yet: the theme's label colour applies */ }
  }

  const compact = {
    /** Core hints → (?) tooltips on their row's label (or the fieldset's legend). skip(hint) leaves one alone. */
    hintsToTooltips(content, { skip = null } = {}) {
      for (const hint of content.querySelectorAll(`p.hint:not(.${c("hint-tip")})`)) {
        if (hint.closest(`.${c("section")}`) || skip?.(hint)) continue;
        const group = hint.closest(".form-group");
        const target = group
          ? group.querySelector(":scope > label, :scope > .form-label, label")
          : hint.parentElement?.matches("fieldset") ? hint.parentElement.querySelector(":scope > legend") : null;
        if (!target) continue;   // standalone hints stay visible
        addHelp(target, hint.innerHTML.trim());
        hint.classList.add(c("hint-tip"));
      }
    },
    /**
     * The window's footer (submit button and its switches) stays at the
     * bottom of the window while the rest scrolls under it. It takes the
     * window's own background when that's solid enough to hide what scrolls
     * behind it.
     */
    pinFooter(root) {
      const win = root?.closest?.(".application") ?? root;
      if (!win?.classList) return;
      win.classList.add(c("pinned-footer"));
      measurePadding(win);
      matchWindowBg(win);
    },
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
    pinTop(root, elements = []) {
      const win = root?.closest?.(".application") ?? root;
      const content = win?.querySelector?.(".window-content") ?? root;
      if (!content) return null;
      const host = content.querySelector(":scope > form") ?? content;
      const els = [...(elements ?? [])].filter(Boolean);
      let block = host.querySelector(`:scope > .${c("pin-top")}`);
      if (!els.length) {
        if (block) { block.before(...block.children); block.remove(); }
        win.classList?.remove(c("pinned-top"));
        return null;
      }
      if (!block) { block = document.createElement("div"); block.className = c("pin-top"); }
      if (host.firstElementChild !== block) host.prepend(block);
      els.forEach((el, i) => { if (block.children[i] !== el) block.insertBefore(el, block.children[i] ?? null); });
      for (const ch of [...block.children]) if (!els.includes(ch)) ch.remove();
      win.classList?.add(c("pinned-top"));
      measurePadding(win);
      matchWindowBg(win);
      return block;
    },
    /**
     * Some modules add their section on every render without removing the last
     * one, so copies pile up: keep only the newest of sibling fieldsets with the
     * same title and the same field names (the kit's own sections stay). Two
     * modules may share a title such as "Advanced", so the names must match too.
     */
    removeDuplicateSections(root) {
      const form = root.querySelector("form") ?? root;
      const namesIn = fs => [...new Set([...fs.querySelectorAll("[name]")].map(el => el.getAttribute("name")))].sort().join("\n");
      const kept = [];
      const all = [...form.querySelectorAll("fieldset")].filter(fs => !fs.classList.contains(c("section")));
      for (const fs of all.reverse()) {
        const title = titleOf(fs.querySelector(":scope > legend"));
        if (!title) continue;
        const names = namesIn(fs), parent = fs.parentElement;
        if (kept.some(k => k.title === title && k.names === names && k.parent === parent)) fs.remove();
        else kept.push({ title, names, parent });
      }
    },
    /**
     * Every core fieldset legend and h2–h4 heading collapses its part (keys
     * fs:<title>, h:<title>). skip(fieldset): leave one alone; by default a
     * fieldset with a single row of fields (Tagger), which has nothing to fold.
     */
    makeDialogCollapsibles(app, content, { skip = singleRow } = {}) {
      for (const fs of content.querySelectorAll("fieldset")) {
        if (fs.classList.contains(c("section")) || kitSectionOf(fs)) continue;
        if (skip?.(fs)) continue;
        const legend = fs.querySelector(":scope > legend");
        if (legend) makeCollapsible(app, legend, () => [fs], `fs:${titleOf(legend)}`);
      }
      for (const h of content.querySelectorAll(headerSelector)) {
        if (h.dataset[`${P}Collapse`] || h.closest(`legend, .${c("section")}`)) continue;
        const key = `h:${titleOf(h)}`;
        h.classList.add(c("section-head"));
        makeCollapsible(app, h, () => [], key);
        // Headings hide their following siblings rather than a box.
        const apply = collapsed => { for (const el of headerPart(h)) el.classList.toggle(c("hidden-by-header"), collapsed); };
        apply(isCollapsed(key));
        h.addEventListener("click", () => apply(isCollapsed(key)));
      }
    }
  };
  /**
   * A section another module built with its own copy of the kit (any prefix, any kit version): a `<x>-section`
   * class with its `data-<x>-key`. It collapses itself; giving it a core arrow too doubled its legend's arrow.
   */
  function kitSectionOf(fs) {
    for (const cls of fs.classList) {
      const m = /^([a-z0-9]+)-section$/.exec(cls);
      if (m && fs.hasAttribute(`data-${m[1]}-key`)) return true;
    }
    return false;
  }
  /** "rgb(r, g, b)" / "rgba(r, g, b, a)" → its alpha (1 when none). */
  const alphaOf = col => { const m = /rgba?\(([^)]+)\)/.exec(col ?? ""); const p = m ? m[1].split(/[ ,/]+/).filter(Boolean) : []; return p.length >= 4 ? Number(p[3]) : m ? 1 : 0; };
  /**
   * The scroller's (.window-content's) padding, in whole pixels, for the pinned
   * parts to reach over: a sticky box stops at the scroller's content edge, so
   * without this the content shows through the padding above the top block
   * and below the footer. Read from the scroller itself, not the block's parent.
   */
  function measurePadding(win) {
    const content = win?.querySelector?.(".window-content");
    if (!content) return;
    try {
      const cs = getComputedStyle(content);
      const px = v => `${Math.round(parseFloat(v) || 0)}px`;
      win.style.setProperty(`--${P}-pad-top`, px(cs.paddingTop));
      win.style.setProperty(`--${P}-pad-bottom`, px(cs.paddingBottom));
      win.style.setProperty(`--${P}-pad-x`, px(cs.paddingLeft));
    } catch { /* no layout yet: the CSS defaults apply */ }
  }

  /** Pinned parts take the window's own background, when it's solid enough to hide what scrolls behind them. */
  function matchWindowBg(win) {
    try {
      const bg = getComputedStyle(win).backgroundColor;
      if (alphaOf(bg) >= 0.9) { win.style.setProperty(`--${P}-window-bg`, bg); win.style.setProperty(`--${P}-footer-bg`, bg); }
    } catch { /* the default background applies */ }
  }

  /**
   * A labelled checkbox beside the window's submit button (Penumbra's
   * Preview, Slow Doors' Loop). The kit only places and labels it; what it
   * does is the module's onChange(checked, event). Safe to call on every
   * render: the same switch (by key) is kept, its label, tooltip and handler
   * updated, and `checked` set when given. Its change event doesn't reach the
   * sheet's own handlers. Returns { label, box } (hide it with label.hidden).
   */
  function footerSwitch(root, { key = "switch", label, hint, checked, onChange } = {}) {
    const button = root?.querySelector?.('button[type="submit"]');
    if (!button) return null;
    let wrap = root.querySelector(`.${c("footer-switch")}[data-${P}-switch="${key}"]`);
    if (!wrap) {
      wrap = document.createElement("label");
      wrap.className = c("footer-switch");
      wrap.dataset[`${P}Switch`] = key;
      wrap.innerHTML = `<input type="checkbox"><span></span>`;
      wrap.querySelector("input").addEventListener("change", ev => { ev.stopPropagation(); wrap._kitOnChange?.(ev.currentTarget.checked, ev); });
      button.parentElement?.classList.add(c("footer-row"));
      button.before(wrap);
    }
    if (label !== undefined) wrap.querySelector("span").textContent = label;
    if (hint) wrap.dataset.tooltip = hint;
    const box = wrap.querySelector("input");
    if (checked !== undefined) box.checked = !!checked;
    if (onChange) wrap._kitOnChange = onChange;
    return { label: wrap, box };
  }

  /** A fieldset holding at most one row of fields (its other children hold no controls). */
  function singleRow(fs) {
    const controls = "input, select, textarea, button, multi-select, multi-checkbox, range-picker, color-picker, file-picker, string-tags, document-tags";
    const rows = [...fs.children].filter(ch => ch.tagName !== "LEGEND" && (ch.matches(controls) || ch.querySelector(controls)));
    return rows.length <= 1;
  }

  /** A heading's part: following siblings up to the next heading of the same or higher level. */
  function headerPart(h) {
    const level = Number(h.tagName[1]);
    const out = [];
    for (let s = h.nextElementSibling; s; s = s.nextElementSibling) {
      if (/^H[2-4]$/.test(s.tagName) && Number(s.tagName[1]) <= level) break;
      if (s.matches(`footer, .form-footer, .${c("section")}`)) break;
      out.push(s);
    }
    return out;
  }

  return { compact, footerSwitch, matchLabelColour };
}
