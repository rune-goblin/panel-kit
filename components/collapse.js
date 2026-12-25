import { createFolds, refit } from "./folds.js";
import { escapeAttr, words } from "./text.js";

export function createCollapse({ P, c, storeKey, collapsedByDefault }) {
  const HELP = `<i class="fa-regular fa-circle-question ${c("help")}"></i>`;

  const { isCollapsed, makeCollapsible, makeDialogCollapsibles } = createFolds({ P, storeKey, collapsedByDefault });

  /* ---------- pieces ---------- */
  /** A (?) icon carrying its own tooltip: tooltips show over the icon only, not the whole label. */
  const helpIcon = text => `<i class="fa-regular fa-circle-question ${c("help")}" data-tooltip="${escapeAttr(words(text))}" aria-hidden="true"></i>`;
  /** A label's (?) icon (made if missing), with the label's own tooltip moved onto it. */
  function helpOf(label) {
    let help = label.querySelector(`:scope > .${c("help")}`);
    if (!help) { label.insertAdjacentHTML("beforeend", HELP); help = label.querySelector(`:scope > .${c("help")}`); }
    if (label.dataset.tooltip !== undefined) {
      if (help.dataset.tooltip === undefined) help.dataset.tooltip = label.dataset.tooltip;
      delete label.dataset.tooltip;
    }
    return help;
  }
  function addHelp(target, text) {
    if (!target || !text) return;
    const help = helpOf(target);
    help.dataset.tooltip = help.dataset.tooltip ? `${help.dataset.tooltip}<br>${text}` : text;
  }

  return { refit, helpIcon, helpOf, addHelp, isCollapsed, makeCollapsible, makeDialogCollapsibles };
}
