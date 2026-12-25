import { escapeHtml } from "./text.js";

export function createMenu(k) {
  const { P, c, i18n, setFieldValue, kindOf } = k;
  // { value, kind }, this client: one clipboard for every module's kit, so a value copied in one panel pastes in another.
  const CLIP = "__panelKitClipboard1";
  const clip = () => globalThis[CLIP] ?? null;
  const menuClass = c("field-menu");
  // The open menu's document listeners; a menu that closes by a choice drops them too, or they would close the next menu.
  let stopMenu = null, opener = null;
  const menu = {
    close() {
      document.querySelectorAll(`.${menuClass}`).forEach(m => m.remove());
      stopMenu?.();
      stopMenu = null;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      opener = null;
    },
    /** items: [{ info, label } | { label, icon, disabled, action }] at screen x, y. */
    open(x, y, items) {
      menu.close();
      const nav = document.createElement("nav");
      nav.className = menuClass;
      nav.setAttribute("role", "menu");
      nav.innerHTML = items.map((it, i) => it.info
        ? `<div class="${c("menu-info")}">${escapeHtml(it.label)}</div>`
        : `<button type="button" role="menuitem" data-i="${i}"${it.disabled ? " disabled" : ""}><i class="${it.icon ?? "fa-solid fa-angle-right"}"></i>${escapeHtml(it.label)}</button>`).join("");
      const focused = document.activeElement;
      document.body.append(nav);
      const r = nav.getBoundingClientRect();
      nav.style.left = `${Math.max(4, Math.min(x, innerWidth - r.width - 4))}px`;
      nav.style.top = `${Math.max(4, Math.min(y, innerHeight - r.height - 4))}px`;
      nav.addEventListener("click", async ev => {
        const b = ev.target.closest("button[data-i]");
        if (!b || b.disabled) return;
        menu.close();
        try { await items[Number(b.dataset.i)].action(); }
        catch (err) { console.error(`${P} | panel menu`, err); if (i18n.menuError) globalThis.ui?.notifications?.error(i18n.menuError); }
      });
      const away = ev => { if (!nav.contains(ev.target)) { opener = null; menu.close(); } };
      const buttons = [...nav.querySelectorAll("button:not([disabled])")];
      const key = ev => {
        if (ev.key === "Escape" || ev.key === "Tab") { ev.preventDefault(); ev.stopPropagation(); menu.close(); return; }
        const at = buttons.indexOf(document.activeElement), last = buttons.length - 1;
        const to = { ArrowDown: at >= last ? 0 : at + 1, ArrowUp: at <= 0 ? last : at - 1, Home: 0, End: last }[ev.key];
        if (to === undefined) return;
        ev.preventDefault();
        ev.stopPropagation();
        buttons[to]?.focus();
      };
      let closed = false;
      stopMenu = () => { closed = true; document.removeEventListener("pointerdown", away, true); document.removeEventListener("keydown", key, true); };
      // After this event: the click that opened the menu would close it.
      setTimeout(() => { if (closed) return; document.addEventListener("pointerdown", away, true); document.addEventListener("keydown", key, true); });
      opener = focused === document.body ? null : focused;
      buttons[0]?.focus({ preventScroll: true });
      return nav;
    },
    /**
     * Right-click menus on a panel (each render; replaces the last one).
     * - fields(): the panel's editable fields;
     * - fieldItems(el): items for one field (right-click its row);
     * - sectionItems(fields): items for a section's fields (right-click its legend / heading);
     * - enabled(): whether to show menus at all (e.g. GM only).
     * Shift + right-click: the browser's own menu. menuHint (i18n) is added to the (?) tooltips.
     */
    attach(root, { fields, fieldItems, sectionItems = null, enabled = () => true, rows = "" }) {
      const flag = `_${P}Menu`;
      root[flag]?.abort();
      const watch = root[flag] = new AbortController();
      root.addEventListener("contextmenu", async ev => {
        if (ev.shiftKey || !enabled()) return;
        const all = fields();
        const legend = ev.target.closest(`legend, .${c("section-head")}, .${c("sub-head")}`);
        if (legend) {
          if (!sectionItems) return;
          const box = legend.matches(`.${c("sub-head")}`) ? legend.parentElement : legend.closest("fieldset") ?? legend.parentElement;
          const inside = all.filter(el => box?.contains(el));
          if (!inside.length) return;
          const items = await sectionItems(inside);
          if (!items?.length) return;
          ev.preventDefault();
          ev.stopPropagation();   // one menu: an outer module's own menu (the same window) doesn't open too
          menu.open(ev.clientX, ev.clientY, items);
          return;
        }
        const row = ev.target.closest(`.${c("row")}, .form-group${rows ? `, ${rows}` : ""}`);
        if (!row) return;
        const inRow = all.filter(el => row.contains(el));
        const el = inRow.find(f => f.contains(ev.target) || f === ev.target) ?? inRow[0];
        if (!el) return;
        ev.preventDefault();
        ev.stopPropagation();
        menu.open(ev.clientX, ev.clientY, await fieldItems(el));
      }, { signal: watch.signal });
      if (i18n.menuHint) {
        for (const tip of root.querySelectorAll(`.${c("help")}[data-tooltip], .${c("label")}[data-tooltip], .form-group > label[data-tooltip]`)) {
          if (tip.dataset[`${P}MenuHint`]) continue;
          tip.dataset[`${P}MenuHint`] = "1";
          tip.dataset.tooltip = `${tip.dataset.tooltip} ${i18n.menuHint}`;
        }
      }
    },
    /** A Copy item for a field (value as the panel reads it). */
    copyItem(el, value, label) { return { label, icon: "fa-solid fa-copy", action: () => { globalThis[CLIP] = { value, kind: kindOf(el) }; } }; },
    /** A Paste item: enabled when the copied value fits this field. labels: { some(valueShown), none }. */
    pasteItem(el, labels, show = v => String(v)) {
      const cb = clip();
      const ok = cb && cb.kind === kindOf(el)
        && (el.tagName !== "SELECT" || [...el.options].some(o => o.value === String(cb.value)));
      return { label: ok ? labels.some(show(cb.value, el)) : labels.none, icon: "fa-solid fa-paste", disabled: !ok, action: () => setFieldValue(el, cb.value) };
    },
    clipboard: () => clip(),
    /**
     * The ready-made menu: right-click a row for Copy, Paste and Reset to default; right-click a section's
     * legend (or a sub-group's title) to reset all of it. One call per render, on the module's own section:
     *   kit.menu.basic(section, { enabled: () => game.user.isGM });
     * - fields(): the fields it covers (default: every named field in `root`).
     * - defaultOf(el): the field's default, or undefined for none (default: blank, for a field that shows its default
     *   as a placeholder, a weighted or % row included; none otherwise).
     * - rows: extra row selectors besides kit rows and Foundry's (\".pwm-prow\").
     * - labels: { copy, paste(valueShown), pasteNone, reset, resetSection } (English by default; i18n.menu* too).
     * Copied values are shared by every module's kit: copy in Slow Doors, paste in Murals.
     */
    basic(root, { fields = null, defaultOf = null, rows = "", enabled = () => true, labels = {} } = {}) {
      if (!root?.querySelectorAll) return;
      const T = { copy: "Copy", paste: v => `Paste (${v})`, pasteNone: "Paste", reset: "Reset to default", resetSection: "Reset all to defaults", ...(i18n.menuLabels ?? {}), ...labels };
      const all = fields ?? (() => [...root.querySelectorAll("[name]")].filter(el => !el.closest(`.${c("field-menu")}`) && !el.matches(`.${c("legend-toggle")}`)));
      const dflt = defaultOf ?? (el => {
        if (el.dataset[`${P}Default`] !== undefined) return "";
        if (el.type === "checkbox" || el.tagName === "SELECT") return undefined;
        const box = el.closest(`.${c("wslide")}, .${c("weighted-fields")}`)?.querySelector(`.${c("wbox")}`);
        return el.hasAttribute?.("placeholder") || box?.placeholder ? "" : undefined;
      });
      const shown = el => v => (el.type === "checkbox" ? (v ? "✓" : "✗") : el.tagName === "SELECT" ? ([...el.options].find(o => o.value === String(v))?.textContent?.trim() ?? String(v)) : String(v === "" || v === null ? "—" : v));
      const valueOf = el => (el.type === "checkbox" ? !!el.checked : el.value);
      menu.attach(root, {
        rows,
        enabled,
        fields: all,
        fieldItems: el => {
          const items = [menu.copyItem(el, valueOf(el), T.copy), menu.pasteItem(el, { some: T.paste, none: T.pasteNone }, shown(el))];
          const d = dflt(el);
          if (d !== undefined) items.push({ label: T.reset, icon: "fa-solid fa-arrow-rotate-left", disabled: String(valueOf(el)) === String(d), action: () => setFieldValue(el, d) });
          return items;
        },
        sectionItems: inside => {
          const resettable = inside.filter(el => dflt(el) !== undefined);
          return resettable.length ? [{ label: T.resetSection, icon: "fa-solid fa-arrow-rotate-left", action: () => resettable.forEach(el => setFieldValue(el, dflt(el))) }] : [];
        }
      });
    }
  };

  return { menu };
}
