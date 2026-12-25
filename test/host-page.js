import { createHosts } from "../host/hosts.js";
import { liveLightSheet } from "../host/light-sheet.js";
import { HOST_KEY, offer } from "../host/registry.js";
import { FakeDocument, moment, operators } from "./document.js";

/** Foundry's globals, as far as the host uses them, and a wall and a light window that draw as Foundry's do. */
export function installPage() {
  const listeners = new Map(), notices = [], wraps = [];
  const page = {
    notices, wraps,
    Hooks: {
      on: (name, fn) => { listeners.set(name, [...listeners.get(name) ?? [], fn]); },
      once: (name, fn) => page.Hooks.on(name, fn),
      callAll: (name, ...args) => { for (const fn of listeners.get(name) ?? []) fn(...args); }
    },
    game: { user: { id: "me", isGM: true } },
    ui: { notifications: { error: text => notices.push(text) } },
    foundry: {
      helpers: { SocketError: class extends Error {} },
      applications: { sheets: { WallConfig: class WallConfig extends PlaceableConfig { static kind = "Wall"; draw = drawWall; } } },
      data: { operators: { ForcedDeletion: operators.remove().constructor, ForcedReplacement: { create: operators.replace } } }
    },
    libWrapper: {
      register(module, path, fn) {
        wraps.push(module);
        const parts = path.split("."), method = parts.pop(), owner = parts.reduce((at, key) => at[key], globalThis), original = owner[method];
        owner[method] = function (...args) { return fn.call(this, original.bind(this), ...args); };
      }
    }
  };
  Object.assign(globalThis, page);
  delete globalThis[Symbol.for(HOST_KEY)];
  document.body.replaceChildren();
  return page;
}

class PlaceableConfig {
  isEditable = true;
  rendered = false;
  _preview = null;
  constructor(doc) { this.document = doc; }
  setPosition() {}

  async render(parts) {
    const { kind } = this.constructor, name = kind === "Wall" ? "WallConfig" : "AmbientLightConfig", first = !this.rendered;
    if (first) this._preview = await this._createPreview(undefined);
    globalThis.Hooks.callAll(`preRender${name}`, this, {}, { isFirstRender: first, parts });
    if (first) {
      this.element = Object.assign(document.createElement("form"), { id: `sheet-${Math.random()}` });
      document.body.append(this.element);
    }
    for (const [part, html] of Object.entries(this.draw(this._preview._source))) {
      if (parts && !parts.includes(part)) continue;
      const el = Object.assign(document.createElement("div"), { innerHTML: html });
      el.dataset.applicationPart = part;
      const old = this.element.querySelector(`[data-application-part="${part}"]`);
      if (old) old.replaceWith(el); else this.element.append(el);
    }
    this.rendered = true;
    globalThis.Hooks.callAll(`render${name}`, this, this.element, {}, {});
    if (!first) this._previewChanges({ angle: "bad" });
  }
  async submit(data) {
    await this._processSubmitData(new Event("submit"), this.element, data);
    return this.close({ submitted: true });
  }
  async close(options = {}) {
    await this._preClose(options);
    this.element.remove();
    this.rendered = false;
    globalThis.Hooks.callAll(`close${this.constructor.kind === "Wall" ? "WallConfig" : "AmbientLightConfig"}`, this);
  }
  async _createPreview() { return { _source: structuredClone(this.document._source), copy: true, updateSource() {} }; }
  _previewChanges(changes) { this._preview.updateSource(changes); }
  _destroyPreview() { if (this._preview === this.document) throw new Error("the real document was destroyed"); }
  async _processSubmitData(_event, _form, data, options) { return this.document.update(data, options); }
  async _preClose() {
    this._destroyPreview();
    this._preview = null;
  }
}

const drawWall = source => ({
  body: `<p class="hint"></p>
    <fieldset class="limits"><div class="form-group"><select name="move"><option value="0"></option><option value="20"></option></select></div></fieldset>
    <fieldset class="doors"><div class="form-group"><input type="number" name="door" value="${source.door}"></div></fieldset>
    <fieldset class="door-animation"><div class="form-group"><input type="number" name="animation.duration" value="${source.animation?.duration ?? 750}"></div></fieldset>`,
  footer: `<footer class="form-footer"><button type="submit">Update</button></footer>`
});
const drawLight = source => ({
  tabs: `<nav></nav>`,
  basic: `<div class="form-group"><input type="number" name="elevation" value="${source.elevation}"></div><div class="form-group"><input type="number" name="rotation" value="${source.rotation}"></div>`,
  footer: `<footer class="form-footer"><button type="submit">Update</button></footer>`
});

const inScene = (kind, source) => {
  const doc = Object.assign(new FakeDocument(source), { documentName: kind, collection: new Set(["doc"]), clone: () => ({ _source: structuredClone(doc._source), updateSource() {} }) });
  doc.listeners.add((...update) => globalThis.Hooks.callAll(`update${kind}`, doc, ...update));
  return doc;
};
export const wallDocument = (source = {}) => inScene("Wall", { c: [0, 0, 100, 0], move: 20, door: 0, animation: null, flags: {}, ...source });
export const lightDocument = (source = {}) => inScene("AmbientLight", { x: 1, y: 2, elevation: 5, rotation: 0, config: { dim: 10, bright: 5 }, flags: {}, ...source });

export const wallSheet = doc => new globalThis.foundry.applications.sheets.WallConfig(doc);
class AmbientLightConfig extends PlaceableConfig { static kind = "AmbientLight"; static DEFAULT_OPTIONS = { actions: {} }; draw = drawLight; }
export const plainLightSheet = doc => new AmbientLightConfig(doc);
export const kitLightSheet = doc => new (liveLightSheet(AmbientLightConfig))(doc);

/** Offers this copy's host under a module's name, and answers which copies were built. */
export function offerCopy(module, version, built = []) {
  offer(() => { built.push(module); return createHosts({ module }); }, version);
  return built;
}

/** A section with one number box per setting key, drawn from the session as the contract asks. */
export function section(module, id, { keys = [], ...rest } = {}) {
  const log = [], name = key => `flags.${module}.${key}`;
  return {
    log, ref: { module, id }, window: "wall", place: "end",
    schema: { module, name, text: key => key, settings: keys.map(key => ({ key, stored: { kind: "number", default: 0 } })) },
    mount(target, host) {
      log.push("mount");
      target.innerHTML = `<fieldset id="${module}-${id}">${keys.map(key => `<div class="form-group"><input type="range"><input type="number" name="${name(key)}" value="${host.session.get(name(key)) ?? ""}"></div>`).join("")}</fieldset>`;
      return { destroy: () => log.push("destroy") };
    },
    ...rest
  };
}

export const type = (el, value, event = "change") => {
  el.value = value;
  el.dispatchEvent(new Event(event, { bubbles: true }));
};
export { moment };
