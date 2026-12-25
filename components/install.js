import { kitCss } from "./css.js";
import { KIT_REVISION, KIT_VERSION } from "./version.js";

export function createInstall(k) {
  const { P, c, tooltipDelay } = k;
  /** Once, at init: the kit's CSS for this prefix, and quicker (?) tooltips. */
  function installStyles() {
    if (typeof document === "undefined") return;
    installTooltips();
    const id = `kit-styles-${P}`;
    if (document.getElementById(id)) return;
    const style = document.createElement("style");
    style.id = id;
    style.dataset.kitVersion = String(KIT_VERSION);
    style.dataset.kitRevision = KIT_REVISION;
    style.textContent = kitCss(P);
    document.head.append(style);
  }

  /**
   * (?) icons show their tooltip after tooltipDelay ms instead of Foundry's
   * 500: Foundry's own tooltip, opened early (game.tooltip.activate); it still
   * closes it as usual. Only this prefix's icons; every other tooltip keeps
   * Foundry's timing.
   */
  function installTooltips() {
    const flag = `_${P}KitTips`;
    if (document[flag]) return;
    document[flag] = true;
    // A form the browser won't save (a value off a box's step or range) says so, once per field, instead of
    // the Update button silently doing nothing (the box may be in a closed tab).
    document.addEventListener("invalid", ev => {
      const el = ev.target;
      if (!el?.name || el[`_${P}Invalid`] === el.value) return;
      el[`_${P}Invalid`] = el.value;
      const row = el.closest?.(`.${c("row")}, .form-group`);
      const label = (row?.querySelector(`.${c("label")}, label`)?.textContent ?? el.name).replace(/\s+/g, " ").trim();
      console.warn(`${P} | panel kit ${KIT_REVISION} | the form can't be saved: "${label}" (${el.name}) holds ${el.value}, which its box won't take (${el.validationMessage})`);
      try { globalThis.ui?.notifications?.warn?.(`"${label}": ${el.validationMessage} (${el.value})`); } catch { /* no notifications */ }
    }, true);
    let timer = null;
    document.addEventListener("pointerover", ev => {
      const el = ev.target?.closest?.(`.${c("help")}[data-tooltip]`);
      if (!el) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const tips = globalThis.game?.tooltip;
        if (!tips || !el.isConnected || !el.matches(":hover") || tips.element === el) return;
        try { tips.activate(el); } catch { /* Foundry shows it at its own pace */ }
      }, tooltipDelay);
    });
    document.addEventListener("pointerout", ev => {
      if (ev.target?.closest?.(`.${c("help")}`)) clearTimeout(timer);
    });
  }

  return { installStyles };
}
