import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { drawSection, kit, openSheet } from "./panel.js";

const { ui } = kit;
let app, slid;

function fakeAnimate(frames) {
  const anim = Object.assign(new EventTarget(), { frames, finished: new Promise(() => {}), reverse: vi.fn() });
  slid.push([this, anim]);
  return anim;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  slid = [];
  Element.prototype.animate = fakeAnimate;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ height: 26, top: 0 });
  app = openSheet();
});
afterEach(() => {
  delete Element.prototype.animate;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const settled = () => new Promise(done => setTimeout(done));
async function drawRows() {
  const section = drawSection(app, ui.row("A", "", ui.number("a", 1)) + ui.row("B", "", ui.number("b", 2)));
  const rows = [...section.querySelectorAll(".pk-row")];
  vi.advanceTimersToNextFrame();
  return rows;
}
const fades = anim => anim.frames.map(frame => frame.opacity);

test("a row that is hidden slides shut, shown until it is, and one that is shown slides open", async () => {
  const [, row] = await drawRows();
  row.hidden = true;
  await settled();
  const [[el, anim]] = slid;
  expect([el, fades(anim).at(-1), row.style.display, row.hidden]).toEqual([row, 0, "block", true]);
  anim.dispatchEvent(new Event("finish"));
  expect(row.hasAttribute("style")).toBe(false);
  row.hidden = false;
  await settled();
  expect([slid.length, slid[1][0], fades(slid[1][1])[0]]).toEqual([2, row, 0]);
});

test("rows hidden side by side go as one block: up one row as they fade, under a mask that shuts over the whole block", async () => {
  const rows = await drawRows();
  Element.prototype.getBoundingClientRect.mockImplementation(function () { const top = rows.indexOf(this) * 30; return { top, bottom: top + 26, height: 26 }; });
  for (const row of rows) row.hidden = true;
  await settled();
  const shut = slid.map(([, anim]) => anim.frames[1]), open = slid.map(([, anim]) => anim.frames[0]);
  expect(shut.map(frame => [frame.opacity, frame.marginBottom, frame.translate])).toEqual([[0, "-26px", "0px -26px"], [0, "-26px", "0px 0px"]]);
  expect(shut.map(frame => frame.clipPath)).toEqual(["inset(26px -100vmax 0px -100vmax)", "inset(-4px -100vmax 30px -100vmax)"]);
  expect(open.map(frame => frame.clipPath)).toEqual(["inset(0px -100vmax -30px -100vmax)", "inset(-30px -100vmax 0px -100vmax)"]);
});

test("a row that turns back mid-slide reverses the slide it is in", async () => {
  const [, row] = await drawRows();
  row.hidden = true;
  await settled();
  row.hidden = false;
  await settled();
  expect([slid.length, slid[0][1].reverse.mock.calls.length]).toEqual([1, 1]);
});

test("the host's hide slides as the hidden attribute does", async () => {
  const [, row] = await drawRows();
  row.setAttribute("data-panel-hide", "");
  await settled();
  expect([slid.length, row.hasAttribute("data-panel-hide")]).toEqual([1, true]);
});

test("what a redraw hides stays still, and so does a hidden field", async () => {
  const section = drawSection(app, ui.row("A", "", ui.number("a", 1)));
  section.querySelector(".pk-row").hidden = true;
  await settled();
  vi.advanceTimersToNextFrame();
  section.querySelector("input").hidden = true;
  await settled();
  expect(slid).toEqual([]);
});

test("nothing slides for a user who asks for reduced motion", async () => {
  window.matchMedia = () => ({ matches: true });
  const [, row] = await drawRows();
  row.hidden = true;
  await settled();
  delete window.matchMedia;
  expect(slid).toEqual([]);
});
