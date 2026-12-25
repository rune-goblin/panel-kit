import { createPins } from "./pins.js";
import { titleOf } from "./text.js";

const CONTROLS = "input, select, textarea, button, multi-select, multi-checkbox, range-picker, color-picker, file-picker, string-tags, document-tags";

const HEADINGS = "h2, h3, h4";

/** A fieldset holding at most one row of fields (its other children hold no controls). */
function singleRow(fieldset) {
  const rows = [...fieldset.children].filter(child => child.tagName !== "LEGEND" && (child.matches(CONTROLS) || child.querySelector(CONTROLS)));
  return rows.length <= 1;
}

/** A section any kit made, whatever its prefix and version. It folds itself, so a second fold would double its arrow. */
function isKitSection(fieldset) {
  return [...fieldset.classList].some(name => {
    const prefix = /^([a-z0-9]+)-section$/.exec(name)?.[1];
    return !!prefix && fieldset.hasAttribute(`data-${prefix}-key`);
  });
}

/** A title and the names of the fields under it: two modules may share a title such as "Advanced". */
function identityOf(fieldset) {
  const names = new Set([...fieldset.querySelectorAll("[name]")].map(el => el.getAttribute("name")));
  return JSON.stringify([titleOf(fieldset.querySelector(":scope > legend")), ...[...names].sort()]);
}

export function createSheet({ P, c, addHelp, isCollapsed, makeCollapsible }) {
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
   * Every core fieldset legend and h2–h4 heading collapses its part (keys
   * fs:<title>, h:<title>). skip(fieldset): leave one alone; by default a
   * fieldset with a single row of fields (Tagger), which has nothing to fold.
   */
  function makeDialogCollapsibles(app, content, { skip = singleRow } = {}) {
    for (const fieldset of content.querySelectorAll("fieldset")) if (!foldsItself(fieldset) && !skip?.(fieldset)) foldFieldset(app, fieldset);
    for (const heading of content.querySelectorAll(HEADINGS)) {
      if (!heading.dataset[`${P}Collapse`] && !heading.closest(`legend, .${c("section")}`)) foldHeading(app, heading);
    }
  }
  const foldsItself = fieldset => isOurs(fieldset) || isKitSection(fieldset);
  function foldFieldset(app, fieldset) {
    const legend = fieldset.querySelector(":scope > legend");
    if (legend) makeCollapsible(app, legend, () => [fieldset], `fs:${titleOf(legend)}`);
  }
  /** Headings hide their following siblings rather than a box. */
  function foldHeading(app, heading) {
    const key = `h:${titleOf(heading)}`;
    heading.classList.add(c("section-head"));
    makeCollapsible(app, heading, () => [], key);
    const apply = () => { for (const el of headerPart(heading)) el.classList.toggle(c("hidden-by-header"), isCollapsed(key)); };
    apply();
    heading.addEventListener("click", apply);
  }
  /** A heading's part: following siblings up to the next heading of the same or higher level. */
  function headerPart(heading) {
    const ends = `${HEADINGS.split(", ").filter(tag => tag <= heading.localName).join(", ")}, footer, .form-footer, .${c("section")}`;
    const part = [];
    for (let el = heading.nextElementSibling; el && !el.matches(ends); el = el.nextElementSibling) part.push(el);
    return part;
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
