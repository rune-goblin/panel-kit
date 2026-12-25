import { createPins } from "./pins.js";
import { titleOf } from "./text.js";

/** A title and the names of the fields under it: two modules may share a title such as "Advanced". */
function identityOf(fieldset) {
  const names = new Set([...fieldset.querySelectorAll("[name]")].map(el => el.getAttribute("name")));
  return JSON.stringify([titleOf(fieldset.querySelector(":scope > legend")), ...[...names].sort()]);
}

export function createSheet({ P, c, addHelp, makeDialogCollapsibles }) {
  const { pinFooter, pinTop } = createPins({ P, c });
  const isOurs = fieldset => fieldset.classList.contains(c("section"));

  /** Core hints → (?) tooltips on their row's label (or the fieldset's legend). skip(hint) leaves one alone. */
  function hintsToTooltips(content, { skip = null } = {}) {
    for (const hint of content.querySelectorAll(`p.hint:not(.${c("hint-tip")})`)) {
      if (hint.closest(`.${c("section")}`) || skip?.(hint)) continue;
      const target = hintTarget(hint);
      if (!target) continue;   // standalone hints stay visible
      addHelp(target, hint.innerHTML.trim());
      hint.classList.add(c("hint-tip"));
    }
  }
  function hintTarget(hint) {
    const group = hint.closest(".form-group");
    if (group) return group.querySelector(":scope > label, :scope > .form-label, label");
    return hint.parentElement.matches("fieldset") ? hint.parentElement.querySelector(":scope > legend") : null;
  }

  /**
   * Some modules add their section on every render without removing the last
   * one, so copies pile up: keep only the newest of sibling fieldsets with the
   * same title and the same field names (the kit's own sections stay).
   */
  function removeDuplicateSections(root) {
    const titled = [...(root.querySelector("form") ?? root).querySelectorAll("fieldset")].filter(fieldset => !isOurs(fieldset) && titleOf(fieldset.querySelector(":scope > legend")));
    const seen = new Map();   // parent → the identities kept in it
    for (const fieldset of titled.reverse()) {
      const parent = fieldset.parentElement, identity = identityOf(fieldset);
      const kept = seen.get(parent) ?? new Set();
      if (kept.has(identity)) fieldset.remove();
      seen.set(parent, kept.add(identity));
    }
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
    const button = root?.querySelector('button[type="submit"]');
    if (!button) return null;
    const wrap = root.querySelector(`.${c("footer-switch")}[data-${P}-switch="${key}"]`) ?? addSwitch(button, key);
    const box = wrap.querySelector("input");
    if (label !== undefined) wrap.querySelector("span").textContent = label;
    if (hint) wrap.dataset.tooltip = hint;
    if (checked !== undefined) box.checked = !!checked;
    if (onChange) wrap._kitOnChange = onChange;
    return { label: wrap, box };
  }
  function addSwitch(button, key) {
    const wrap = Object.assign(document.createElement("label"), { className: c("footer-switch"), innerHTML: `<input type="checkbox"><span></span>` });
    wrap.dataset[`${P}Switch`] = key;
    wrap.querySelector("input").addEventListener("change", ev => { ev.stopPropagation(); wrap._kitOnChange?.(ev.currentTarget.checked, ev); });
    button.parentElement.classList.add(c("footer-row"));
    button.before(wrap);
    return wrap;
  }

  return { compact: { hintsToTooltips, pinFooter, pinTop, removeDuplicateSections, makeDialogCollapsibles }, footerSwitch };
}
