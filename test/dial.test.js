import { beforeEach, expect, test } from "vitest";
import { drawSection, field, kit, openSheet } from "./panel.js";

let app, heard;
beforeEach(() => {
  app = openSheet();
  heard = [];
  for (const kind of ["input", "change"]) app.form.addEventListener(kind, ev => heard.push([kind, ev.target.value]));
});
function draw(value = "", more = {}) {
  const section = drawSection(app, kit.rows.fields("", { angle: value }, [{ key: "angle", dial: true, default: 0, ...more }]));
  const dial = section.querySelector(".pk-dial");
  dial.getBoundingClientRect = () => ({ left: 100, top: 100, width: 28, height: 28 });
  return { box: field(section, "angle"), dial, arm: () => dial.style.getPropertyValue("--pk-arm") };
}
// Offsets from the dial's middle.
const at = (el, kind, dx, dy, more = {}) => el.dispatchEvent(new MouseEvent(kind, { bubbles: true, cancelable: true, clientX: 114 + dx, clientY: 114 + dy, buttons: kind === "pointerup" ? 0 : 1, ...more }));

test("the arm follows the pointer clockwise from up, and the box changes once, on release", () => {
  const { box, dial, arm } = draw();
  at(dial, "pointerdown", 0, -10);
  at(document, "pointermove", 10, 0);
  at(document, "pointermove", -50, 0);
  expect([box.value, arm(), heard]).toEqual(["-90", "-90deg", [["input", "0"], ["input", "90"], ["input", "-90"]]]);
  at(document, "pointerup", -50, 0);
  expect(heard.slice(3)).toEqual([["change", "-90"]]);
  at(document, "pointermove", 10, 0);
  expect(box.value).toBe("-90");
});

test("Foundry's own pointermove on the canvas leaves the turn going", () => {
  const { dial } = draw(), canvas = document.body.appendChild(document.createElement("canvas"));
  at(dial, "pointerdown", 10, 0);
  at(canvas, "pointermove", 0, 10, { buttons: 0 });
  canvas.remove();
  expect(heard).toEqual([["input", "90"]]);
  at(document, "pointerup", 10, 0);
  expect(heard.slice(1)).toEqual([["change", "90"]]);
});

test("Shift snaps to 15 degrees and Alt turns by tenths", () => {
  const { box, dial } = draw();
  at(dial, "pointerdown", 100, -90, { shiftKey: true });
  expect(box.value).toBe("45");
  at(document, "pointermove", 100, -90, { altKey: true });
  expect(box.value).toBe("48");
  at(document, "pointermove", 100, -91, { altKey: true });
  expect(box.value).toBe("47.7");
});

test("zero turns where 0 points, and the number stays in its range", () => {
  const { box, dial, arm } = draw("", { zero: 180 });
  expect(arm()).toBe("180deg");
  at(dial, "pointerdown", 0, 10);
  expect(box.value).toBe("0");
  at(document, "pointermove", 10, 0);
  expect([box.value, arm()]).toEqual(["-90", "90deg"]);
  const whole = draw("", { min: 0, max: 360 });
  at(whole.dial, "pointerdown", -10, 0);
  expect(whole.box.value).toBe("270");
});

test("the arm follows a typed number, one set from code, and a reset to the default", () => {
  const { box, arm } = draw(30);
  const seen = [arm()];
  box.value = "60";
  box.dispatchEvent(new Event("input", { bubbles: true }));
  seen.push(arm());
  kit.showValue(box, -45);
  seen.push(arm());
  kit.setFieldValue(box, "");
  expect([...seen, arm()]).toEqual(["30deg", "60deg", "-45deg", "0deg"]);
});

test("a disabled box holds its dial still", () => {
  const { box, dial } = draw(30);
  box.disabled = true;
  at(dial, "pointerdown", 10, 0);
  expect([box.value, heard]).toEqual(["30", []]);
});
