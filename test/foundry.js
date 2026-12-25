import { vi } from "vitest";
import { kit } from "./panel.js";

const SIZE = { width: 200, height: 320 };

/** jsdom lays nothing out, so every element gets one size. */
export function layOut() {
  const box = { left: 0, top: 0, ...SIZE };
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([box]);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(box);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(SIZE.width);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(SIZE.height);
}

/** As much of Foundry's window class as the preview window uses. */
export class ApplicationV2 {
  rendered = false;
  minimized = false;
  constructor({ position }) { this.position = { ...position }; }
  async render() {
    if (!this.element) document.body.append(this.element = document.createElement("div"));
    this.rendered = true;
    this._replaceHTML(await this._renderHTML(), this.element);
    await this._onRender({}, {});
  }
  async close() {
    this.rendered = false;
    this._onClose({});
    this.element.remove();
  }
  async maximize() { this.minimized = false; }
  bringToFront() {}
  async _onRender() {}
  _onPosition() {}
  _onClose() {}
}

/** An open sheet with a preview card and the fields x, y and glow. saved: each change it hears. */
export function openCard(preview, name = "Sheet") {
  const element = document.createElement("div");
  element.className = "application";
  document.body.append(element);
  const sheet = { element, document: { name }, close() {} }, saved = [];
  element.addEventListener("change", ({ target }) => saved.push([target.name, target.type === "checkbox" ? target.checked : target.value]));
  const draw = () => {
    element.innerHTML = `<fieldset>${preview.cardHtml()}<input type="number" name="x" value="0"><input type="number" name="y" value="0"><input type="checkbox" name="glow"></fieldset>`;
    return preview.bind(sheet, { root: element.firstElementChild });
  };
  return { sheet, saved, draw, control: draw(), canvas: element.querySelector("canvas") };
}

export const pointer = (el, kind, x, y = 0, keys = {}) => el.dispatchEvent(new MouseEvent(`pointer${kind}`, { clientX: x, clientY: y, bubbles: true, cancelable: true, ...keys }));
export const press = (window, id) => window.element.querySelector(`[data-pk-pv="${id}"]`).click();
export const panelRow = (name, value) => kit.ui.row(name, "", kit.ui.number(name, value, {}));
