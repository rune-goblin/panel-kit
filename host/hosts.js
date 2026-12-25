import { light } from "./light.js";
import { HOST_MINOR } from "./version.js";
import { wall } from "./wall.js";
import { fieldNames, OpenWindow, refKey } from "./window.js";

/** @import { Contribution, Hosts, WindowKind } from "./host" */
/** @import { Adapter } from "./window.js" */

/** The chosen host's answers to the light sheet, whose class may come from another copy of the kit. */
export const SHEET_KEY = Symbol.for("rune-goblin.panel-sheet.1");
/** Marks a light sheet class that hands its saving to the host. */
export const LIVE_SHEET = Symbol.for("rune-goblin.panel-live-sheet.1");

const ADAPTERS = [wall, light];
const WALL_SHEET = "foundry.applications.sheets.WallConfig.prototype";
const WORDS = {
  rejected: "The change could not be saved. The window shows the saved value again.",
  restore: "The window closed, but its changes could not be undone."
};

/**
 * The methods of a PlaceableConfig that the host takes part in. `next` is Foundry's own.
 * @typedef {object} SheetMethods
 * @property {(app: any, next: (...args: any[]) => any, data?: object) => Promise<any>} createPreview
 * @property {(app: any, next: (...args: any[]) => any, changes: object) => void} previewChanges
 * @property {(app: any, next: (...args: any[]) => any) => void} destroyPreview
 * @property {(app: any, next: (...args: any[]) => any, event: Event, form: HTMLFormElement, data: Record<string, unknown>, options?: object) => Promise<any>} processSubmitData
 * @property {(app: any, next: (...args: any[]) => any, options?: { submitted?: boolean }) => Promise<void>} preClose
 */

/** Makes this copy's host the page's. @param {{ module: string, words?: Partial<typeof WORDS> }} copy @returns {Hosts & { [SHEET_KEY]: SheetMethods }} */
export function createHosts({ module, words = {} }) {
  const texts = { ...WORDS, ...words };
  /** @type {Contribution<any>[]} */ const contributions = [];
  /** @type {Map<any, OpenWindow>} */ const windows = new Map();
  /** @type {Set<WindowKind>} */ const stoodDown = new Set();

  /** @param {string} message @param {unknown} error */
  const report = (message, error) => console.error(`${module} | panel host | ${message}`, error);
  /** @param {"rejected" | "restore"} problem @param {unknown} error */
  function tell(problem, error) {
    report(texts[problem], error);
    // Foundry shows the server's own words for a refusal.
    if (problem === "rejected" && error instanceof foundry.helpers.SocketError) return;
    ui.notifications.error(texts[problem]);
  }

  /** @param {any} app */
  const adapterFor = app => ADAPTERS.find(({ documentName }) => documentName === app.document?.documentName);

  /** @param {any} app @param {Adapter} adapter */
  function isLive({ constructor, document, isEditable }, { kind }) {
    if (!game.user.isGM || !isEditable || stoodDown.has(kind) || !document.collection?.has(document.id)) return false;
    return kind === "wall" ? wallIsWrapped : !!constructor[LIVE_SHEET];
  }

  /** @param {any} app @param {Adapter} adapter */
  function open(app, adapter) {
    windows.get(app)?.dispose();
    const window = new OpenWindow({ app, adapter, live: isLive(app, adapter), contributions: contributions.filter(({ window: kind }) => kind === adapter.kind), report, tell });
    windows.set(app, window);
    return window;
  }

  /** The window edits the document itself, so Foundry's own preview must leave its values alone. @param {any} app */
  const editsDocument = app => !!windows.get(app)?.session.live && app._preview === app.document;

  /** @type {SheetMethods} */
  const sheet = {
    async createPreview(app, next, data = {}) {
      const adapter = adapterFor(app);
      if (!adapter) return next(data);
      if (open(app, adapter).session.live) return app.document;
      if (adapter.kind !== "wall") return next(data);
      // The real wall stays on the map, with its label and its handles: this copy is never drawn.
      const copy = app.document.clone(data);
      copy._destroyed = true;
      return copy;
    },
    previewChanges(app, next, changes) { if (!editsDocument(app)) next(changes); },
    destroyPreview(app, next) { if (!editsDocument(app)) next(); },
    async processSubmitData(app, next, event, form, data, options = {}) {
      const window = windows.get(app);
      return window ? window.session.submit(data, options, (sent, sentOptions) => next(event, form, sent, sentOptions)) : next(event, form, data, options);
    },
    async preClose(app, next, options = {}) {
      await windows.get(app)?.session.close({ submitted: options.submitted });
      return next(options);
    }
  };

  /** @returns {boolean} */
  function wrapWall() {
    /** @type {[string, (app: any, next: (...args: any[]) => any, ...args: any[]) => any][]} */
    const methods = [["_createPreview", sheet.createPreview], ["_previewChanges", sheet.previewChanges], ["_destroyPreview", sheet.destroyPreview], ["_processSubmitData", sheet.processSubmitData], ["_preClose", sheet.preClose]];
    try {
      for (const [name, method] of methods) libWrapper.register(module, `${WALL_SHEET}.${name}`, /** @this {any} @param {any} next @param {any[]} args */ function (next, ...args) { return method(this, next, ...args); }, "MIXED");
      return true;
    } catch (error) {
      report("the wall window could not be wrapped, so it saves as Foundry's own", error);
      return false;
    }
  }

  /** Wall Profile's releases before the host put a copy of their own in the window. @param {any} app */
  function takeOver(app) {
    if (!windows.get(app)?.session.live || app._preview === app.document) return;
    if (app._preview?.rendered) app._preview.object.destroy({ children: true });
    app._preview = app.document;
  }

  /** @param {Adapter} adapter */
  function follow({ sheet: name, documentName, kind, shape }) {
    const adapter = /** @type {Adapter} */ (ADAPTERS.find(other => other.kind === kind));
    Hooks.on(`preRender${name}`, (/** @type {any} */ app, /** @type {any} */ _context, /** @type {any} */ options) => {
      const window = !windows.has(app) || (options.isFirstRender && windows.get(app)?.session.state !== "open") ? open(app, adapter) : windows.get(app);
      takeOver(app);
      window?.lift(options.parts);
    });
    Hooks.on(`render${name}`, (/** @type {any} */ app) => windows.get(app)?.drawn());
    Hooks.on(`close${name}`, (/** @type {any} */ app) => {
      windows.get(app)?.dispose();
      windows.delete(app);
    });
    Hooks.on(`update${documentName}`, (/** @type {any} */ document, /** @type {any} */ changes, /** @type {any} */ options, /** @type {string} */ userId) => {
      for (const window of windows.values()) if (window.document === document) window.session.updated(changes, options, userId);
    });
    /** @param {any} object @param {any} shown the object whose shape the fields take */
    const showDrag = (object, shown) => {
      if (!object.isPreview || object._previewType === "config" || !object._original) return;
      for (const window of windows.values()) if (window.document === object._original.document) window.session.mapMoved(shape(shown.document));
    };
    Hooks.on(`refresh${documentName}`, (/** @type {any} */ object) => showDrag(object, object));
    Hooks.on(`destroy${documentName}`, (/** @type {any} */ object) => showDrag(object, object._original));
  }

  /** @param {Contribution<any>} contribution */
  function holderOf(contribution) {
    const { window: kind, ref, standsInFor } = contribution, names = new Set(fieldNames(contribution)), key = refKey(ref);
    return contributions.find(other => {
      const paired = standsInFor?.some(stood => refKey(stood) === refKey(other.ref)) || other.standsInFor?.some(stood => refKey(stood) === key);
      return other.window === kind && (refKey(other.ref) === key || (!paired && fieldNames(other).some(name => names.has(name))));
    });
  }

  const wallIsWrapped = wrapWall();
  ADAPTERS.forEach(follow);

  return {
    minor: HOST_MINOR,
    contribute(contribution) {
      const holder = holderOf(contribution);
      if (holder) return report(`the section ${refKey(contribution.ref)} is refused: ${refKey(holder.ref)} already holds its name or one of its fields`, contribution);
      contributions.push(contribution);
      contributions.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.ref.module.localeCompare(b.ref.module));
    },
    of: app => windows.get(app) ?? null,
    standDown(kind, reason) {
      stoodDown.add(kind);
      console.info(`${module} | panel host | the ${kind} window saves as it did before the kit: ${reason}`);
    },
    [SHEET_KEY]: sheet
  };
}
