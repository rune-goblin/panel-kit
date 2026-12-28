import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { drawSection, field, kit, openSheet } from "./panel.js";

let win, form;
beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = `<div class="application"><div class="window-content"><form>
    <h3>Head</h3><p id="one">One</p><h4>Sub</h4><p id="two">Two</p><h3>Next</h3><p id="three">Three</p>
    <fieldset id="core"><legend>Core</legend><div class="form-group"><label>X</label><input name="x"><p class="hint">About X</p></div><div class="form-group"><label>Y</label><input name="y"></div></fieldset>
    <fieldset id="tag"><legend>Tagger</legend><input name="tag"></fieldset>
    <p class="hint" id="alone">Alone</p><footer><button type="submit">Save</button></footer></form></div></div>`;
  win = document.querySelector(".application");
  form = win.querySelector("form");
});
afterEach(() => vi.unstubAllGlobals());
const app = () => ({ element: win, setPosition() {} });
const hidden = id => win.querySelector(`#${id}`).classList.contains("pk-hidden-by-header");

test("a core hint moves into a (?), and a hint of its own stays", () => {
  kit.compact.hintsToTooltips(win);
  kit.compact.hintsToTooltips(win);
  expect(win.querySelector("#core label .pk-help").dataset.tooltip).toBe("About X");
  expect([...win.querySelectorAll(".pk-hint-tip")].map(el => el.textContent)).toEqual(["About X"]);
});

test("a heading folds what follows it, up to the next of its level", () => {
  kit.compact.makeDialogCollapsibles(app(), win);
  win.querySelector("h3").click();
  expect([hidden("one"), hidden("two"), hidden("three")]).toEqual([true, true, false]);
});

test("a core section folds, and one with a single row has nothing to fold", () => {
  kit.compact.makeDialogCollapsibles(app(), win);
  win.querySelector("#core legend").click();
  expect([win.querySelector("#core").classList.contains("pk-collapsed"), win.querySelector("#tag .pk-chev")]).toEqual([true, null]);
});

test("pinTop keeps its elements in order, takes any list, and puts them back", () => {
  kit.compact.pinTop(win, win.querySelectorAll("h4, #three"));
  const block = form.firstElementChild;
  expect([block.className, [...block.children].map(el => el.textContent)]).toEqual(["pk-pin-top", ["Sub", "Three"]]);
  kit.compact.pinTop(win, [win.querySelector("h4")]);
  expect(block.children.length).toBe(1);
  kit.compact.pinTop(win, []);
  expect([win.querySelector(".pk-pin-top"), win.classList.contains("pk-pinned-top"), !!win.querySelector("h4")]).toEqual([null, false, true]);
});

test("pinFooter marks the window", () => {
  kit.compact.pinFooter(form);
  expect(win.classList.contains("pk-pinned-footer")).toBe(true);
});

test("a footer switch is kept between renders and keeps its change to itself", () => {
  const heard = [], sheet = vi.fn();
  form.addEventListener("change", sheet);
  const add = () => kit.footerSwitch(win, { label: "Loop", hint: "Again", onChange: on => heard.push(on) });
  const first = add(), again = add();
  first.box.click();
  expect([again.box === first.box, first.label.textContent, heard, sheet.mock.calls.length]).toEqual([true, "Loop", [true], 0]);
});

test("a part handed over says so, and is given back", () => {
  const part = win.querySelector("#core");
  kit.handOver(part, "From the Mural section");
  kit.handOver(part, "From another");
  expect([...part.querySelectorAll(".pk-handed-note")].map(el => el.textContent)).toEqual(["From another"]);
  kit.handOver(part, null);
  expect([part.classList.contains("pk-handed"), part.querySelector(".pk-handed-note")]).toEqual([false, null]);
});

test("a scroll the user didn't make is put back", () => {
  const content = win.querySelector(".window-content"), sheet = app();
  Object.defineProperties(content, { scrollHeight: { value: 900 }, clientHeight: { value: 300 } });
  kit.keepScroll(sheet, form);
  win.dispatchEvent(new Event("wheel"));
  content.scrollTop = 120;
  content.dispatchEvent(new Event("scroll"));
  content.scrollTop = 0;
  kit.keepScroll(sheet, form);
  expect(content.scrollTop).toBe(120);
});

test("the wheel over a slider scrolls the page, on Foundry's own rows too", () => {
  const foundry = vi.fn(), wheel = el => el.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, bubbles: true, cancelable: true }));
  window.addEventListener("wheel", foundry);
  form.insertAdjacentHTML("beforeend", '<div class="form-group"><input type="range"></div>');
  const slider = form.querySelector("input[type=range]");
  wheel(slider);
  expect(foundry).toHaveBeenCalledTimes(1);
  kit.keepScroll(app(), form);
  expect([wheel(slider), foundry.mock.calls.length]).toEqual([true, 1]);
  wheel(form);
  expect(foundry).toHaveBeenCalledTimes(2);
  window.removeEventListener("wheel", foundry);
});

test("a held scroll bar keeps its scroll however long the drag, and a scroll after the release is put back", () => {
  const content = win.querySelector(".window-content"), now = vi.spyOn(performance, "now").mockReturnValue(1000);
  const scrollTo = (at, top) => { now.mockReturnValue(at); content.scrollTop = top; content.dispatchEvent(new Event("scroll")); return content.scrollTop; };
  Object.defineProperties(content, { scrollHeight: { value: 900 }, clientHeight: { value: 300 } });
  kit.keepScroll(app(), form);
  content.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, buttons: 1 }));
  expect([scrollTo(1100, 50), scrollTo(3000, 200), scrollTo(9000, 400)]).toEqual([50, 200, 400]);
  const canvas = document.body.appendChild(document.createElement("canvas"));
  canvas.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, buttons: 0 }));
  canvas.remove();
  expect(scrollTo(9900, 450)).toBe(450);
  document.dispatchEvent(new MouseEvent("pointermove", { buttons: 0 }));
  expect(scrollTo(10600, 0)).toBe(450);
  now.mockRestore();
});

test("one of Foundry's older windows, whose element is a jQuery object, works the same", () => {
  const sheet = openSheet(), old = { element: { 0: sheet.element, length: 1, jquery: "3" }, setPosition() {} };
  const section = drawSection(sheet, kit.ui.row("A", "", kit.ui.number("a", 1, {})));
  sheet.form.insertAdjacentHTML("beforeend", '<input name="other" value="4">');
  expect(() => { kit.ui.finish(old, section); kit.keepScroll(old, sheet.form); }).not.toThrow();
  const control = kit.preview.define({}).bind(old, { root: section });
  expect([control.scope, control.num("other")]).toEqual([sheet.element, 4]);
  expect(field(section, "a").value).toBe("1");
});

test("the module's settings become a title and a line, and others stay", () => {
  document.body.innerHTML = `<div id="settings">
    <div class="form-group"><label>Mine</label><input name="mod.one"><p class="hint">Short words. And the rest.</p></div>
    <div class="form-group"><label>Theirs</label><input name="other.one"><p class="hint">Theirs. All of it.</p></div></div>`;
  const root = document.querySelector("#settings");
  kit.settings.compact(root, { module: "mod" });
  const [row] = kit.settings.compact(root, { module: "mod" });
  expect([row.querySelector(".pk-setting-short").textContent, row.querySelector(".pk-help").dataset.tooltip]).toEqual(["Short words.", "Short words. And the rest."]);
  expect(root.querySelectorAll(".pk-setting").length).toBe(1);
});

test("pinned parts take the window's solid colour, or the picture behind a window without one, and follow a change of theme", () => {
  const look = () => ["window-image", "window-bg", "footer-bg"].map(name => win.style.getPropertyValue(`--pk-${name}`));
  win.style.backgroundImage = 'url("paper.jpg")';
  kit.compact.pinFooter(form);
  const paper = look();
  win.style.backgroundImage = "none";
  win.style.backgroundColor = "rgb(11, 10, 19)";
  kit.compact.pinFooter(form);
  expect([paper[0].includes("paper.jpg"), paper.slice(1), look()]).toEqual([true, ["transparent", "transparent"], ["", "rgb(11, 10, 19)", "rgb(11, 10, 19)"]]);
});

test("a change of theme repaints the pinned parts of an open window", async () => {
  win.style.backgroundColor = "rgb(11, 10, 19)";
  kit.compact.pinFooter(form);
  win.style.backgroundColor = "rgb(220, 218, 205)";
  document.body.classList.toggle("theme-light");
  await Promise.resolve();
  document.body.classList.toggle("theme-light");
  expect(win.style.getPropertyValue("--pk-footer-bg")).toBe("rgb(220, 218, 205)");
});
