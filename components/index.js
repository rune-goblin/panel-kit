import { createPreview } from "./preview.js";
import { createCollapse } from "./collapse.js";
import { createWeighted } from "./weighted.js";
import { createValues } from "./values.js";
import { createWiring } from "./wiring.js";
import { createDial } from "./dial.js";
import { createLabels } from "./labels.js";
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
 * - i18n: { menuError, menuHint, menuLabels } for the menu, localized.
 * - tooltipDelay: ms before a (?) icon's tooltip shows (Foundry's own is 500).
 */
export function createKit({ prefix: P = "pk", storeKey, collapsedByDefault = /^$/, i18n = {}, tooltipDelay = 150 } = {}) {
  const c = name => `${P}-${name}`;
  const { refit, helpIcon, helpOf, addHelp, makeCollapsible, makeDialogCollapsibles } = createCollapse({ P, c, storeKey, collapsedByDefault });
  const { weighted, weightedOf, wireWeighted, weightedMarkup } = createWeighted({ P, c });
  const { dialMarkup, syncDial, wireDials } = createDial({ P, c });
  const { fieldValue, showValue, setFieldValue, syncSlider, syncSwatch, kindOf, valueInForce } = createValues({ P, c, weightedOf, syncDial });
  const { linkSliders, wireLinks, wireSteps, wireSwatches } = createWiring({ P, c, syncSlider, syncSwatch });
  const { nameControls, matchLabelColour } = createLabels({ P, c });
  const { dim, wireNeeds, followSelect, handOver } = createFollow({ P, c, valueInForce });
  const { compact, footerSwitch } = createSheet({ P, c, addHelp, makeDialogCollapsibles });
  const { settings } = createSettings({ c, addHelp });
  const { ui } = createUi({
    P, c, helpIcon, makeCollapsible, weightedMarkup, dialMarkup,
    wireControls: section => { for (const wire of [linkSliders, wireWeighted, wireSwatches, wireLinks, wireSteps, wireDials, nameControls]) wire(section); },
    wireWindow: (win, section) => { wireNeeds(win, section); matchLabelColour(win, section); }
  });
  const { menu } = createMenu({ P, c, i18n, setFieldValue, kindOf });
  const { installStyles } = createInstall({ P, c, tooltipDelay });
  const { rows } = createRows({ c, ui });
  const preview = createPreview({ P, c, installStyles, ui, menu, dim, fieldValue, showValue });
  return {
    version: KIT_VERSION, prefix: P, cls: c, installStyles,
    ui, rows, compact, menu, settings,
    escapeAttr, escapeHtml, raw,
    helpIcon, helpOf, addHelp, makeCollapsible, refit, keepScroll,
    weighted, weightedOf, fieldValue, valueInForce, showValue, setFieldValue,
    dim, followSelect, handOver, footerSwitch, preview
  };
}
