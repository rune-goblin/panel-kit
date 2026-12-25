import { EDITS } from "./events.js";
import { cssName } from "./text.js";

/** The window's side panel: the sheet's fields again, each showing and setting the sheet's own. */
export function createPanel({ P, c, def, attempt, ui, menu, dim, showValue }) {
  let syncing = false;   // the panel is being filled from the sheet, so its fields don't write back
  const linkOf = (ctl, button) => ctl.scope?.querySelector(`[data-${P}-link="${cssName(button.dataset[`${P}Link`])}"]`);

  /** Wires a freshly drawn panel to its sheet, until the signal aborts. window: Foundry's window round it. */
  function wirePanel(panel, { ctl, window, signal }) {
    const keepsItsSize = { element: window.element, setPosition() {} };   // when a sub-group folds
    ui.finish(keepsItsSize, panel);
    const mirror = ev => {
      const field = syncing ? null : ev.target.closest("[name]"), name = field?.getAttribute("name");
      if (!field || (def.mirror && !def.mirror(name))) return;
      ctl.setRaw(name, field.type === "checkbox" ? field.checked : field.value, ev.type);
    };
    for (const type of EDITS) panel.addEventListener(type, mirror, { signal });
    // A pair's link button here works the sheet's (the sheet keeps it).
    panel.addEventListener("click", ev => {
      const button = ev.target.closest(`[data-${P}-link]`);
      if (button) linkOf(ctl, button)?.setAttribute("aria-pressed", button.getAttribute("aria-pressed"));
    }, { signal });
    if (def.menu !== false) attempt(" menu", () => addMenu(panel));
    attempt(" panel", () => def.panelWired?.(panel, ctl, window));
  }
  /** The same right-click menu as the sheet (Copy, Paste, Reset to default), through the mirror. */
  function addMenu(panel) {
    const { enabled, defaultOf, rows, labels } = def.menu ?? {};
    menu.basic(panel, { enabled: enabled ?? (() => globalThis.game?.user?.isGM ?? true), defaultOf, rows, labels });
  }

  /** The panel's fields from the sheet's (all but the one being typed in), and what's dimmed or disabled there. */
  function refreshPanel(panel, { ctl, window }) {
    syncing = true;
    attempt(" panel", () => {
      for (const el of panel.querySelectorAll("[name]")) copyField(el, ctl.field(el.getAttribute("name")));
      for (const button of panel.querySelectorAll(`[data-${P}-link]`)) {
        const source = linkOf(ctl, button);
        if (source) button.setAttribute("aria-pressed", source.getAttribute("aria-pressed") ?? "false");
      }
      def.panelRefresh?.(panel, ctl, window);
    });
    syncing = false;
  }
  function copyField(el, source) {
    if (!source) return;
    const row = el.closest(`.${c("row")}, .form-group`) ?? el.parentElement;
    if (!row.contains(document.activeElement)) showValue(el, el.type === "checkbox" ? source.checked : source.value);
    el.disabled = !!source.disabled;
    dim(row, "sheet", !!source.closest(`.${c("na")}`));
  }

  return { wirePanel, refreshPanel };
}
