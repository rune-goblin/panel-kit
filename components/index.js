import { createPreview } from "./preview.js";
import { createCollapse } from "./collapse.js";
import { createWeighted } from "./weighted.js";
import { createValues } from "./values.js";
import { createWiring } from "./wiring.js";
import { createFollow } from "./follow.js";
import { createSheet } from "./sheet.js";
import { createSettings } from "./settings.js";
import { createUi } from "./ui.js";
import { createMenu } from "./menu.js";
import { createInstall } from "./install.js";
import { createRows } from "./rows.js";
import { keepScroll } from "./scroll.js";
import { escapeAttr, escapeHtml, raw } from "./text.js";
import { KIT_VERSION } from "./version.js";

export { kitCss } from "./css.js";
export { KIT_REVISION, KIT_VERSION } from "./version.js";

/**
 * A kit for one module.
 * - prefix: the module's class prefix ("pn", "sd", "hm").
 * - storeKey: localStorage key for remembered collapse state.
 * - collapsedByDefault: keys matching start closed (default: none).
 * - headerSelector: core headings that collapse what follows them.
 * - i18n: { menuError, menuHint, menuLabels } for the menu, defaultChoice: word => the first choice of a select with a
 *   default ("Default (Stretch)"); all localized.
 * - tooltipDelay: ms before a (?) icon's tooltip shows (Foundry's own is 500).
 */
export function createKit({ prefix = "pk", storeKey, collapsedByDefault = /^$/, headerSelector = "h2, h3, h4", i18n = {}, tooltipDelay = 150 } = {}) {
  const k = { P: prefix, c: name => `${prefix}-${name}`, storeKey, collapsedByDefault, headerSelector, i18n, tooltipDelay };
  // Each part reads what the parts before it made.
  for (const create of [createCollapse, createWeighted, createValues, createWiring, createFollow, createSheet, createSettings, createUi, createMenu, createInstall, createRows]) Object.assign(k, create(k));
  const kit = {
    version: KIT_VERSION, prefix, cls: k.c, installStyles: k.installStyles,
    ui: k.ui, rows: k.rows, compact: k.compact, menu: k.menu, settings: k.settings,
    escapeAttr, escapeHtml, raw,
    helpIcon: k.helpIcon, helpOf: k.helpOf, addHelp: k.addHelp, makeCollapsible: k.makeCollapsible, refit: k.refit, keepScroll,
    weighted: k.weighted, weightedOf: k.weightedOf, fieldValue: k.fieldValue, valueInForce: k.valueInForce, showValue: k.showValue, setFieldValue: k.setFieldValue,
    dim: k.dim, followSelect: k.followSelect, handOver: k.handOver, footerSwitch: k.footerSwitch
  };
  kit.preview = createPreview(kit);
  return kit;
}
