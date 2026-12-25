import { flatten } from "../lib/paths.js";
import { hosts } from "./registry.js";
import { LIVE_SHEET, SHEET_KEY } from "./hosts.js";

/** @import { SheetMethods } from "./hosts.js" */

/** What Foundry's Reset button puts back. */
const RESET = ["vision", "config.coloration", "config.contrast", "config.attenuation", "config.luminosity", "config.saturation", "config.shadows"];

/** @returns {SheetMethods} */
const host = () => /** @type {any} */ (hosts())[SHEET_KEY];

/** A light sheet whose edits live in the host's session. A module registers the class it gets. @param {any} Base Foundry's AmbientLightConfig, or a subclass @returns {any} */
export function liveLightSheet(Base) {
  return class LiveLightSheet extends Base {
    static [LIVE_SHEET] = true;
    static DEFAULT_OPTIONS = { actions: { reset: LiveLightSheet.#reset } };

    /** @param {object} [data] */
    async _createPreview(data) { return host().createPreview(this, given => super._createPreview(given), data); }
    /** @param {object} changes */
    _previewChanges(changes) { host().previewChanges(this, given => super._previewChanges(given), changes); }
    _destroyPreview() { host().destroyPreview(this, () => super._destroyPreview()); }
    /** @param {Event} event @param {HTMLFormElement} form @param {Record<string, unknown>} data @param {object} [options] */
    async _processSubmitData(event, form, data, options) { return host().processSubmitData(this, (...args) => super._processSubmitData(...args), event, form, data, options); }
    /** @param {object} options */
    async _preClose(options) { return host().preClose(this, given => super._preClose(given), options); }

    /** @this {any} @param {Event} event @param {HTMLElement} target */
    static #reset(event, target) {
      const session = hosts().of(this)?.session;
      if (!session?.live) return Base.DEFAULT_OPTIONS.actions?.reset?.call(this, event, target);
      event.preventDefault();
      const defaults = flatten(this.document.constructor.cleanData());
      session.setMany(Object.fromEntries(RESET.map(name => [name, defaults[name]])));
    }
  };
}
