import { expect, test } from "vitest";
import { countListeners, drawSection, field, kit, openSheet, type } from "./panel.js";

const FIELDS = [
  { key: "swirl", min: 0, max: 10, step: 1, default: 0 },
  { key: "speed", min: 0, max: 10, step: 1, default: 5, needs: "swirl" }
];
const rows = () => kit.rows.fields("", {}, FIELDS);
const idle = section => field(section, "speed").closest(".pk-row").classList.contains("pk-na");

test("a row that needs another follows it after a redraw", () => {
  const app = openSheet();
  drawSection(app, rows());
  const section = drawSection(app, rows());
  expect(idle(section)).toBe(true);
  type(field(section, "swirl"), "3");
  expect(idle(section)).toBe(false);
});

test("redraws leave one section's listeners on the window", () => {
  const app = openSheet(), held = countListeners(app.element);
  drawSection(app, rows());
  const once = held();
  for (let i = 0; i < 10; i++) drawSection(app, rows());
  expect(once).toBeGreaterThan(0);
  expect(held()).toBe(once);
});

test("a redraw without dependent rows drops the last one's listeners", () => {
  const app = openSheet(), held = countListeners(app.element);
  drawSection(app, rows());
  drawSection(app, "");
  expect(held()).toBe(0);
});

test("two sections in one window each keep their listeners", () => {
  const app = openSheet();
  app.form.innerHTML = ["one", "two"].map(id =>
    `<fieldset class="pk-section" data-pk-key="${id}">${kit.rows.fields(`${id}.`, {}, FIELDS)}</fieldset>`).join("");
  const sections = [...app.form.children];
  for (const section of sections) kit.ui.finish(app, app.form, section);
  for (const [i, id] of ["one", "two"].entries()) {
    type(field(sections[i], `${id}.swirl`), "3");
    expect(field(sections[i], `${id}.speed`).closest(".pk-row").classList.contains("pk-na")).toBe(false);
  }
});

test("followSelect follows the select after redraws, with one section's listeners", () => {
  const app = openSheet();
  app.element.insertAdjacentHTML("afterbegin", '<select name="type"><option>swing</option><option>slide</option></select>');
  const select = field(app.element, "type"), held = countListeners(app.element);
  let section;
  const draw = () => {
    section = drawSection(app, kit.ui.row("Bars", "", "<input>", { attrs: { "data-pk-types": "slide" } }));
    kit.followSelect(app.element, section, '[name="type"]');
  };
  draw();
  const once = held();
  for (let i = 0; i < 10; i++) draw();
  expect(held()).toBe(once);
  const row = section.querySelector(".pk-row");
  expect(row.classList.contains("pk-na")).toBe(true);
  type(select, "slide");
  expect(row.classList.contains("pk-na")).toBe(false);
});
