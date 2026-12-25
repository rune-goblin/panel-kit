import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApplicationV2, layOut, openCard, panelRow, pointer, press } from "./foundry.js";
import { field, kit, type } from "./panel.js";

let a, b, preview, window, draws, given;
const settle = () => vi.advanceTimersByTimeAsync(400);
const part = name => window.element.querySelector(`.pk-pv-${name}`);
const pressed = id => window.element.querySelector(`[data-pk-pv="${id}"]`).getAttribute("aria-pressed");

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  document.body.innerHTML = "";
  localStorage.clear();
  layOut();
  globalThis.foundry = { applications: { api: { ApplicationV2 } } };
  draws = [];
  given = [];
  preview = kit.preview.define({
    title: control => control?.doc.name ?? "None",
    views: [{ id: "mode", options: [{ value: "lit", label: "Lit" }, { value: "image", label: "Image" }] }, { id: "eye", default: true, label: "Eye" }],
    toolbar: ["tool", "view", "play:x"].map(id => ({ id, label: id, run: (control, info) => given.push([id, control, info.window]) })),
    panel: control => panelRow("x", control.num("x")) + '<input type="checkbox" name="glow">',
    panelWired: (panel, control, shown) => given.push(["wired", control, shown]),
    draw: (canvas, { ctl, where, view, playing }) => {
      draws.push({ sheet: ctl.doc.name, where, view, playing });
      return { inner: { x: 0, y: 0, w: 10, h: 10 }, moving: ctl.value("glow") };
    }
  });
  a = openCard(preview, "A");
  b = openCard(preview, "B");
  window = await preview.open();
  await settle();
});
afterEach(async () => {
  await window.close();
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete globalThis.foundry;
});

test("the window follows the sheet used last, and a pinned one stays", async () => {
  expect(window.title).toBe("B");
  a.sheet.element.dispatchEvent(new Event("focusin"));
  await settle();
  expect(window.title).toBe("A");
  press(window, "pin");
  await settle();
  b.sheet.element.dispatchEvent(new Event("focusin"));
  await settle();
  expect(window.title).toBe("A");
  press(window, "pin");
  await settle();
  expect(window.title).toBe("B");
});

test("a sheet that closes hands the window to the one before", async () => {
  preview.drop(b.sheet);
  await settle();
  expect(window.title).toBe("A");
  preview.drop(a.sheet);
  await settle();
  expect([window.title, !!part("empty")]).toEqual(["None", true]);
});

test("the panel and the sheet keep each other's values", async () => {
  type(field(part("panel"), "x"), "44");
  field(part("panel"), "glow").click();
  expect(b.saved).toEqual([["x", "44"], ["glow", true]]);
  type(field(b.sheet.element, "x"), "7");
  await settle();
  expect([field(part("panel"), "x").value, b.saved.length]).toEqual(["7", 3]);
});

test("the module's calls get Foundry's window, whatever its buttons are called", () => {
  for (const id of ["tool", "view", "play:x"]) press(window, id);
  expect(given).toEqual(["wired", "tool", "view", "play:x"].map(id => [id, b.control, window]));
});

test("the view switches redraw the window and are remembered", async () => {
  press(window, "view:mode:image");
  press(window, "view:eye");
  await settle();
  expect(draws.findLast(draw => draw.where === "window").view).toEqual({ mode: "image", eye: false });
  expect(["view:mode:lit", "view:mode:image", "view:eye"].map(pressed)).toEqual(["false", "true", "false"]);
  expect(JSON.parse(localStorage.getItem("pk.preview.view"))).toEqual({ mode: "image", eye: false });
});

test("one card plays at a time, until Play is switched off", async () => {
  field(b.sheet.element, "glow").click();
  await settle();
  draws.length = 0;
  await settle();
  expect([...new Set(draws.map(draw => draw.where))]).toEqual(["window"]);
  press(window, "play");
  await settle();
  draws.length = 0;
  await settle();
  expect(draws).toEqual([]);
});

test("the divider keeps room for the panel, remembers its place, and a double-click resets it", () => {
  const split = part("split"), width = () => part("body").style.getPropertyValue("--pk-pv-panel-w");
  expect(width()).toBe("340px");
  pointer(split, "down", 300);
  pointer(split, "move", 900);
  pointer(split, "up", 900);
  expect([width(), JSON.parse(localStorage.getItem("pk.preview.panel"))]).toEqual(["220px", { width: 220 }]);
  split.dispatchEvent(new MouseEvent("dblclick", { cancelable: true }));
  expect([width(), localStorage.getItem("pk.preview.panel")]).toEqual(["340px", null]);
});
