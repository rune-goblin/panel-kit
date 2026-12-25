import { escapeHtml, oneLine, titleOf } from "./text.js";

/** A description's first sentence (the whole of it when it has just one). */
const firstSentence = text => /^(.+?[.!?])(?=\s+\S)/.exec(text)?.[1] ?? text;

/** The words at a setting's name key with `.Short` for `.Name`, when that key exists. */
function shortTwin(id) {
  const { i18n, settings } = globalThis.game ?? {};
  const name = settings?.settings.get(id)?.name;
  if (typeof name !== "string" || !name.endsWith(".Name")) return "";
  const key = name.replace(/\.Name$/, ".Short");
  return i18n.has(key, false) ? i18n.localize(key) : "";
}

export function createSettings({ c, addHelp }) {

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
  function compact(root, { module, short = "auto", skip = null } = {}) {
    if (!root || !module) return [];
    const rows = rowsOf(root, module).filter(([row, id]) => !skip?.(id, row));
    for (const [row, id] of rows) {
      row.classList.add(c("setting"));
      describe(row, () => shortFor(module, id, row, short));
    }
    const done = rows.map(([row]) => row);
    markOwnPages(done);
    return done;
  }

  /** [row, setting id] for each of the module's settings. */
  function rowsOf(root, module) {
    const rows = new Map();
    for (const el of root.querySelectorAll(`[name^="${module}."], [data-setting-id^="${module}."]`)) {
      const row = el.closest(".form-group");
      if (row && root.contains(row) && !rows.has(row)) rows.set(row, row.dataset.settingId ?? row.querySelector(`[name^="${module}."]`)?.getAttribute("name") ?? "");
    }
    return [...rows];
  }

  function describe(row, shortText) {
    const label = row.querySelector(":scope > label"), hint = row.querySelector("p.hint");
    const done = row.querySelector(`:scope > .${c("setting-short")}`) || hint?.classList.contains(c("hint-tip"));
    if (!label || done) return;
    const full = titleOf(hint), text = oneLine(shortText()) || firstSentence(full);
    hint?.classList.add(c("hint-tip"));
    if (full && text !== full) addHelp(label, hint.innerHTML.trim());
    if (text) addLine(row, label, { text, full: hint?.innerHTML.trim() || escapeHtml(text) });
  }

  /** One line under the title, in the description's own look. Where the window cuts it short, the (?) gets the rest. */
  function addLine(row, label, { text, full }) {
    const line = Object.assign(document.createElement("p"), { className: `hint ${c("setting-short")}`, textContent: text });
    row.append(line);   // a direct child of the row, wherever Foundry put its hint; the grid places it
    const check = () => {
      if (!line.isConnected || label.querySelector(`:scope > .${c("help")}`)) return;
      if (line.scrollWidth > line.clientWidth + 1) addHelp(label, full);
    };
    check();
    requestAnimationFrame(check);
  }

  /** A setting's short description: `short` (map or function), else its name key's `.Short` twin. */
  function shortFor(module, id, row, short) {
    if (typeof short === "function") return short(id, row);
    if (short === "auto") return shortTwin(id);
    return short?.[id] ?? short?.[id.replace(`${module}.`, "")];
  }

  /** A page holding only this module's rows (its own category): rows closer together. */
  function markOwnPages(rows) {
    for (const page of new Set(rows.map(row => row.parentElement))) {
      const groups = [...page.querySelectorAll(":scope > .form-group")];
      page.classList.toggle(c("settings-page"), groups.length > 0 && groups.every(group => rows.includes(group)));
    }
  }

  return { settings: { compact } };
}
