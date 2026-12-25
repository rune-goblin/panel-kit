import { kitCss } from "./css.js";
import { once } from "./once.js";
import { titleOf } from "./text.js";
import { KIT_REVISION, KIT_VERSION } from "./version.js";

export function createInstall({ P, c, tooltipDelay }) {
  const iconOf = target => target.closest?.(`.${c("help")}[data-tooltip]`);

  /** At init: the kit's CSS for this prefix, and quicker (?) tooltips. */
  function installStyles() {
    if (typeof document === "undefined") return;   // a module's own startup tests run without a page
    if (once(document, `_${P}Kit`)) {
      document.addEventListener("invalid", reportInvalid, true);
      quickenTooltips();
    }
    const id = `kit-styles-${P}`;
    if (document.getElementById(id)) return;
    const style = Object.assign(document.createElement("style"), { id, textContent: kitCss(P) });
    Object.assign(style.dataset, { kitVersion: KIT_VERSION, kitRevision: KIT_REVISION });
    document.head.append(style);
  }

  /**
   * A form the browser won't save says which field stops it, once for each value: the box may be in a closed tab, and
   * the Update button would silently do nothing.
   */
  function reportInvalid({ target: el }) {
    if (!el.name || el[`_${P}Invalid`] === el.value) return;
    el[`_${P}Invalid`] = el.value;
    const label = titleOf(el.closest(`.${c("row")}, .form-group`)?.querySelector(`.${c("label")}, label`)) || el.name;
    console.warn(`${P} | panel kit ${KIT_REVISION} | the form can't be saved: "${label}" (${el.name}) holds ${el.value}, which its box won't take (${el.validationMessage})`);
    globalThis.ui?.notifications?.warn(`"${label}": ${el.validationMessage} (${el.value})`);
  }

  /** This prefix's (?) icons open Foundry's own tooltip after tooltipDelay ms, ahead of Foundry's 500. */
  function quickenTooltips() {
    let timer = null;
    document.addEventListener("pointerover", ev => {
      const icon = iconOf(ev.target);
      if (!icon) return;
      clearTimeout(timer);
      timer = setTimeout(() => showTooltip(icon), tooltipDelay);
    });
    document.addEventListener("pointerout", ev => { if (iconOf(ev.target)) clearTimeout(timer); });
  }
  function showTooltip(icon) {
    const tooltip = globalThis.game?.tooltip;
    if (tooltip && icon.matches(":hover") && tooltip.element !== icon) tooltip.activate(icon);
  }

  return { installStyles };
}
