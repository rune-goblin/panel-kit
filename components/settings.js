import { escapeHtml } from "./text.js";

export function createSettings(k) {
  const { c, addHelp } = k;
  /**
   * Foundry's Game Settings window is shared by every module: the kit touches
   * only this module's rows (their fields named `<module>.<key>`), never the
   * window or anyone else's. Each row is a title line (title, (?), control)
   * with one line of description under it:
   * - that line is the short description: the setting's name key with `.Short`
   *   for `.Name` (PENUMBRA.Bounce.Feature.Name → PENUMBRA.Bounce.Feature.Short),
   *   when that key exists; or `short` (a map by key, or (id, row) => text);
   *   else the description's first sentence. It keeps the description's look;
   * - the full description goes behind a (?) after the title, whenever the line
   *   doesn't already show all of it (or is cut short by the window's width);
   * - spacing: --<p>-setting-line-gap (title to its line), --<p>-setting-gap
   *   (between settings, on a page that holds only this module's rows);
   * - boxes and selects take the kit's height.
   * Call it in the module's renderSettingsConfig hook (safe on every render).
   * skip(id, row): leave a row as Foundry has it. Returns the rows.
   */
  const settings = {
    compact(root, { module, short = "auto", skip = null } = {}) {
      if (!root?.querySelectorAll || !module) return [];
      const rows = new Set();
      for (const el of root.querySelectorAll(`[name^="${module}."], [data-setting-id^="${module}."]`)) {
        const row = el.matches?.(".form-group") ? el : el.closest(".form-group");
        if (row && root.contains(row)) rows.add(row);
      }
      for (const row of rows) {
        const id = row.dataset.settingId ?? row.querySelector(`[name^="${module}."]`)?.getAttribute("name") ?? "";
        if (skip?.(id, row)) { rows.delete(row); continue; }
        row.classList.add(c("setting"));
        const label = row.querySelector(":scope > label");
        const hint = row.querySelector(":scope > p.hint, :scope > .form-fields + p.hint, p.hint");
        if (!label || row.querySelector(`:scope > .${c("setting-short")}`) || hint?.classList.contains(c("hint-tip"))) continue;
        const full = hint?.innerHTML.trim() ?? "";
        const fullText = (hint?.textContent ?? "").replace(/\s+/g, " ").trim();
        const text = (shortFor(module, id, row, short) || firstSentence(fullText)).trim();
        if (hint) hint.classList.add(c("hint-tip"));
        if (full && text !== fullText) addHelp(label, full);
        if (!text) continue;
        // One line under the title, in the description's own look (it is a hint too).
        const line = document.createElement("p");
        line.className = `hint ${c("setting-short")}`;
        line.textContent = text;
        row.append(line);   // a direct child of the row, wherever Foundry put its hint; the grid places it
        // Cut short by the window's width: the (?) gets the rest.
        const check = () => {
          if (!line.isConnected || label.querySelector(`:scope > .${c("help")}`)) return;
          if (line.scrollWidth > line.clientWidth + 1) addHelp(label, full || escapeHtml(text));
        };
        check();
        globalThis.requestAnimationFrame?.(check);
      }
      // A page holding only this module's rows (its own category): rows closer together.
      for (const parent of new Set([...rows].map(r => r.parentElement).filter(Boolean))) {
        const groups = [...parent.querySelectorAll(":scope > .form-group")];
        parent.classList.toggle(c("settings-page"), groups.length > 0 && groups.every(g => rows.has(g)));
      }
      return [...rows];
    }
  };
  /** A description's first sentence (the whole of it when it has just one). */
  function firstSentence(t) {
    const m = /^(.+?[.!?])(?=\s+\S)/.exec(t);
    return m ? m[1] : t;
  }
  /** A setting's short description: `short` (map or function), else its name key's `.Short` twin. */
  function shortFor(module, id, row, short) {
    const key = id.startsWith(`${module}.`) ? id.slice(module.length + 1) : id;
    if (typeof short === "function") return short(id, row) || "";
    if (short && typeof short === "object") return short[id] ?? short[key] ?? "";
    if (short !== "auto") return "";
    const i18n = globalThis.game?.i18n;
    const name = globalThis.game?.settings?.settings?.get?.(id)?.name;
    if (!i18n || typeof name !== "string" || !name.endsWith(".Name")) return "";
    const k = `${name.slice(0, -5)}.Short`;
    const has = typeof i18n.has === "function" ? i18n.has(k, false) : i18n.localize(k) !== k;
    return has ? i18n.localize(k) : "";
  }

  return { settings };
}
