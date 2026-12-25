import { blank } from "../lib/numbers.js";
import { createPopup } from "./menu-popup.js";

const CLIP = "__panelKitClipboard1";   // { value, kind }: global, so a value copied in one module's panel pastes in another's
const LABELS = { copy: "Copy", paste: v => `Paste (${v})`, pasteNone: "Paste", reset: "Reset to default", resetSection: "Reset all to defaults" };
const RESET_ICON = "fa-solid fa-arrow-rotate-left";

const optionOf = (select, value) => [...select.options].find(option => option.value === String(value));
const valueOf = el => (el.type === "checkbox" ? !!el.checked : el.value);
function shownIn(el, v) {
  if (el.type === "checkbox") return v ? "✓" : "✗";
  if (el.tagName === "SELECT") return optionOf(el, v)?.textContent.trim() ?? String(v);
  return blank(v) ? "—" : String(v);
}

export function createMenu({ P, c, i18n, setFieldValue, kindOf }) {
  const { open, close } = createPopup({ P, c, i18n });
  const clipboard = () => globalThis[CLIP] ?? null;
  const fits = (el, copied) => copied?.kind === kindOf(el) && (el.tagName !== "SELECT" || !!optionOf(el, copied.value));

  /** A Copy item for a field (value as the panel reads it). */
  function copyItem(el, value, label) {
    return { label, icon: "fa-solid fa-copy", action: () => { globalThis[CLIP] = { value, kind: kindOf(el) }; } };
  }
  /** A Paste item: enabled when the copied value fits this field. labels: { some(valueShown), none }. */
  function pasteItem(el, labels, show = v => String(v)) {
    const copied = clipboard(), ok = fits(el, copied);
    return { label: ok ? labels.some(show(copied.value, el)) : labels.none, icon: "fa-solid fa-paste", disabled: !ok, action: () => setFieldValue(el, copied.value) };
  }

  /** The section or sub-group whose title was clicked. */
  function titledBox(target) {
    const title = target.closest(`legend, .${c("section-head")}, .${c("sub-head")}`);
    if (!title || title.matches(`.${c("sub-head")}`)) return title?.parentElement ?? null;
    return title.closest("fieldset") ?? title.parentElement;
  }
  function clickedField(target, all, rows) {
    const row = target.closest(`.${c("row")}, .form-group${rows ? `, ${rows}` : ""}`);
    const inRow = row ? all.filter(el => row.contains(el)) : [];
    return inRow.find(el => el.contains(target)) ?? inRow[0] ?? null;
  }

  function addMenuHints(root) {
    const labels = [`.${c("help")}`, `.${c("label")}`, ".form-group > label"].map(label => `${label}[data-tooltip]`);
    for (const tip of root.querySelectorAll(labels.join(", "))) {
      if (tip.dataset[`${P}MenuHint`]) continue;
      tip.dataset[`${P}MenuHint`] = "1";
      tip.dataset.tooltip = `${tip.dataset.tooltip} ${i18n.menuHint}`;
    }
  }

  /**
   * Right-click menus on a panel (each render; replaces the last one).
   * - fields(): the panel's editable fields;
   * - fieldItems(el): items for one field (right-click its row);
   * - sectionItems(fields): items for a section's fields (right-click its legend / heading);
   * - enabled(): whether to show menus at all (e.g. GM only).
   * Shift + right-click: the browser's own menu. menuHint (i18n) is added to the (?) tooltips.
   */
  function attach(root, { fields, fieldItems, sectionItems = null, enabled = () => true, rows = "" }) {
    const flag = `_${P}Menu`;
    root[flag]?.abort();
    const watch = root[flag] = new AbortController();
    const itemsAt = target => {
      const all = fields(), box = titledBox(target);
      if (!box) { const el = clickedField(target, all, rows); return el && fieldItems(el); }
      const inside = all.filter(el => box.contains(el));
      return inside.length ? sectionItems?.(inside) : null;
    };
    root.addEventListener("contextmenu", async ev => {
      if (ev.shiftKey || !enabled()) return;
      const { clientX, clientY } = ev, items = itemsAt(ev.target);
      if (!items || items.length === 0) return;
      ev.preventDefault();
      ev.stopPropagation();   // one menu: an outer module's own menu (the same window) doesn't open too
      const ready = await items;   // a supplier may look its items up first
      if (ready?.length) open(clientX, clientY, ready);
    }, { signal: watch.signal });
    if (i18n.menuHint) addMenuHints(root);
  }

  /** Blank, for a field that shows its default while blank; undefined for a field with no default. */
  function blankDefault(el) {
    if (el.dataset[`${P}Default`] !== undefined) return "";
    if (el.type === "checkbox" || el.tagName === "SELECT") return undefined;
    return el.hasAttribute("placeholder") ? "" : undefined;
  }
  const namedFields = root => [...root.querySelectorAll(`[name]:not(.${c("legend-toggle")})`)].filter(el => !el.closest(`.${c("field-menu")}`));

  /**
   * The ready-made menu: right-click a row for Copy, Paste and Reset to default; right-click a section's
   * legend (or a sub-group's title) to reset all of it. One call per render, on the module's own section:
   *   kit.menu.basic(section, { enabled: () => game.user.isGM });
   * - fields(): the fields it covers (default: every named field in `root`).
   * - defaultOf(el): the field's default, or undefined for none (default: blank, for a field that shows its default
   *   as a placeholder, a weighted or % row included; none otherwise).
   * - rows: extra row selectors besides kit rows and Foundry's (".pwm-prow").
   * - labels: { copy, paste(valueShown), pasteNone, reset, resetSection } (English by default; i18n.menu* too).
   */
  function basic(root, { fields = null, defaultOf = null, rows = "", enabled = () => true, labels = {} } = {}) {
    if (!root) return;
    const say = { ...LABELS, ...i18n.menuLabels, ...labels }, dflt = defaultOf ?? blankDefault;
    const resetItem = (el, to) => ({ label: say.reset, icon: RESET_ICON, disabled: String(valueOf(el)) === String(to), action: () => setFieldValue(el, to) });
    const fieldItems = el => {
      const to = dflt(el);
      return [
        copyItem(el, valueOf(el), say.copy), pasteItem(el, { some: say.paste, none: say.pasteNone }, v => shownIn(el, v)),
        ...(to === undefined ? [] : [resetItem(el, to)])
      ];
    };
    const sectionItems = inside => {
      const resettable = inside.filter(el => dflt(el) !== undefined);
      return resettable.length ? [{ label: say.resetSection, icon: RESET_ICON, action: () => resettable.forEach(el => setFieldValue(el, dflt(el))) }] : [];
    };
    attach(root, { rows, enabled, fields: fields ?? (() => namedFields(root)), fieldItems, sectionItems });
  }

  return { menu: { open, close, attach, copyItem, pasteItem, clipboard, basic } };
}
