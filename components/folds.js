import { titleOf } from "./text.js";

const CONTROLS = "input, select, textarea, button, multi-select, multi-checkbox, range-picker, color-picker, file-picker, string-tags, document-tags";
const HEADINGS = ["h2", "h3", "h4"];
/** On a section of the window host whose contribution says `folds: false`. */
export const UNFOLDED = "data-panel-unfolded";
const FOLDS = /^data-([a-z0-9]+)-collapse$/;

/** @param {any} app */
export const refit = app => { try { app.setPosition({ height: "auto" }); } catch { /* window closing */ } };

/** A fieldset holding at most one row of fields (its other children hold no controls). @param {Element} fieldset */
function singleRow(fieldset) {
  const rows = [...fieldset.children].filter(child => child.tagName !== "LEGEND" && (child.matches(CONTROLS) || child.querySelector(CONTROLS)));
  return rows.length <= 1;
}

/** A section any kit made, whatever its prefix and version. It folds itself, so a second fold would double its arrow. @param {Element} el */
function isKitSection(el) {
  return [...el.classList].some(name => {
    const prefix = /^([a-z0-9]+)-section$/.exec(name)?.[1];
    return !!prefix && el.hasAttribute(`data-${prefix}-key`);
  });
}

/** Titles that fold what they head, remembered per client under `storeKey`. @param {{ P: string, storeKey?: string, collapsedByDefault?: RegExp }} options */
export function createFolds({ P, storeKey = "", collapsedByDefault = /^$/ }) {
  const c = (/** @type {string} */ name) => `${P}-${name}`;
  const own = `data-${P}-collapse`;

  /** @returns {Record<string, boolean>} */
  const load = () => { try { return JSON.parse(localStorage.getItem(storeKey) ?? "{}") ?? {}; } catch { return {}; } };
  /** @param {string} key @param {boolean} collapsed */
  function save(key, collapsed) {
    try { localStorage.setItem(storeKey, JSON.stringify({ ...load(), [key]: collapsed })); }
    catch { /* storage unavailable: not remembered */ }
  }
  /** @param {string} key */
  function isCollapsed(key) {
    const all = load();
    return key in all ? !!all[key] : collapsedByDefault.test(key);
  }

  /** @param {Element} el */
  function addChevron(el) {
    if (el.querySelector(`:scope > .${c("chev")}`)) return;
    const i = el.ownerDocument.createElement("i");
    i.className = `fa-solid fa-chevron-down ${c("chev")}`;
    i.setAttribute("role", "button");
    i.setAttribute("aria-label", titleOf(el));
    i.tabIndex = 0;
    i.addEventListener("keydown", ev => {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      ev.preventDefault();
      i.click();
    });
    el.prepend(i);
  }

  /**
   * Click `head` to collapse what `getBoxes()` returns (re-queried each time,
   * so parts the app re-renders are found again); remembered under `key`.
   * @param {any} app @param {HTMLElement} head @param {() => (Element | null | undefined)[]} getBoxes @param {string} key
   */
  function makeCollapsible(app, head, getBoxes, key) {
    const apply = (/** @type {boolean} */ collapsed) => {
      head.classList.toggle(c("collapsed"), collapsed);
      head.querySelector(`:scope > .${c("chev")}`)?.setAttribute("aria-expanded", String(!collapsed));
      for (const box of getBoxes()) box?.classList.toggle(c("collapsed"), collapsed);
    };
    if (head.closest(`[${UNFOLDED}]`)) return apply;
    addChevron(head);
    apply(isCollapsed(key));
    if (head.hasAttribute(own)) return apply;
    head.setAttribute(own, key);
    head.addEventListener("click", ev => {
      if (/** @type {Element} */ (ev.target).closest(`[class$="-help"], input, button, select, a`)) return;
      const collapsed = !isCollapsed(key);
      save(key, collapsed);
      apply(collapsed);
      refit(app);
    });
    return apply;
  }

  const foldsForAnother = (/** @type {Element} */ head) => [...head.attributes].some(({ name }) => name !== own && FOLDS.test(name));
  const inKitSection = (/** @type {Element} */ el) => {
    for (let at = el.parentElement; at; at = at.parentElement) if (at.classList.contains(c("section")) || isKitSection(at)) return true;
    return false;
  };

  /**
   * Every core fieldset legend and h2–h4 heading collapses its part (keys
   * fs:<title>, h:<title>). skip(fieldset): leave one alone; by default a
   * fieldset with a single row of fields (Tagger), which has nothing to fold.
   * @param {any} app @param {Element} content @param {{ skip?: ((fieldset: Element) => boolean) | null }} [options]
   */
  function makeDialogCollapsibles(app, content, { skip = singleRow } = {}) {
    for (const fieldset of content.querySelectorAll("fieldset")) if (!fieldset.classList.contains(c("section")) && !isKitSection(fieldset) && !skip?.(fieldset)) foldFieldset(app, fieldset);
    for (const heading of /** @type {NodeListOf<HTMLElement>} */ (content.querySelectorAll(HEADINGS.join(", ")))) {
      if (!heading.hasAttribute(own) && !foldsForAnother(heading) && !heading.closest(`legend, [${UNFOLDED}]`) && !inKitSection(heading)) foldHeading(app, heading);
    }
  }
  /** @param {any} app @param {Element} fieldset */
  function foldFieldset(app, fieldset) {
    const legend = /** @type {HTMLElement | null} */ (fieldset.querySelector(":scope > legend"));
    if (legend && !foldsForAnother(legend)) makeCollapsible(app, legend, () => [fieldset], legend.getAttribute(own) ?? `fs:${titleOf(legend)}`);
  }
  /** Headings hide their following siblings rather than a box. @param {any} app @param {HTMLElement} heading */
  function foldHeading(app, heading) {
    const key = `h:${titleOf(heading)}`;
    heading.classList.add(c("section-head"));
    makeCollapsible(app, heading, () => [], key);
    const apply = () => { for (const el of headerPart(heading)) el.classList.toggle(c("hidden-by-header"), isCollapsed(key)); };
    apply();
    heading.addEventListener("click", apply);
  }
  /** A heading's part: following siblings up to the next heading of the same or higher level. @param {Element} heading */
  function headerPart(heading) {
    const ends = `${HEADINGS.filter(tag => tag <= heading.localName).join(", ")}, footer, .form-footer, .${c("section")}`;
    const part = [];
    for (let el = heading.nextElementSibling; el && !el.matches(ends); el = el.nextElementSibling) part.push(el);
    return part;
  }

  return { isCollapsed, makeCollapsible, makeDialogCollapsibles };
}

/** The folding rules that hold in any window, apart from a kit's compact layout. @param {string} p */
export const foldCss = p => {
  const box = `fieldset:has(> legend > .${p}-chev.${p}-chev.${p}-chev)`;   // tripled: above Foundry's and the compact layout's fieldset rules
  return `
.${p}-chev { font-size: 0.7em; margin-right: 0.35em; transition: transform 120ms; vertical-align: 0.1em; }
.${p}-chev:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 2px; }
.${p}-collapsed > legend .${p}-chev, legend.${p}-collapsed .${p}-chev, .${p}-section-head.${p}-collapsed .${p}-chev, .${p}-sub-head.${p}-collapsed .${p}-chev { transform: rotate(-90deg); }
/* A box that folds: the chevron stands in its top left corner and the left edge runs down from it (drawn apart, so it starts below the chevron, and round the bottom corner). Folded, it is its title and a straight line. */
${box} { position: relative; margin-top: 4px; margin-left: 6px; padding-left: 11px; border-left-width: 0; border-top-left-radius: 0; }
${box}::before { content: ""; position: absolute; left: 0; top: 5px; bottom: -2px; width: 12px; box-sizing: border-box; border: inherit; border-width: 0 0 2px 2px; border-bottom-left-radius: inherit; pointer-events: none; }
${box} > legend { margin-left: -17px; padding-left: 0; }
${box} > legend > .${p}-chev { width: 13px; margin-right: 5px; text-align: center; }
${box} > legend:has(> .${p}-legend-toggle) > .${p}-chev { margin-right: 0; }   /* that legend has a gap of its own */
${box}.${p}-collapsed { padding-block: 0; border-radius: 0; border-right-color: transparent; border-bottom-color: transparent; }
${box}.${p}-collapsed::before { display: none; }
`;
};
