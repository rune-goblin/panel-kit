import { expect, test } from "vitest";
import { kitCss } from "../components/index.js";
import { drawSection, kit, openSheet } from "./panel.js";

test("every look variable the kit uses is declared, and can be set for all modules at once", () => {
  const css = kitCss("pk"), root = css.match(/:root \{([^\n]*)\}/)[1];
  const declared = [...root.matchAll(/--pk-([\w-]+): var\(--panel-kit-([\w-]+),/g)];
  expect(declared.every(([, own, shared]) => own === shared)).toBe(true);
  const names = new Set(declared.map(([, own]) => own));
  const measured = ["arm", "unit-ch", "unit-gap", "label-colour", "pad-top", "pad-bottom", "pad-x", "window-bg", "window-image", "footer-bg", "pv-panel-w"];
  const used = new Set([...css.matchAll(/var\(--pk-([\w-]+)/g)].map(([, name]) => name));
  expect([...used].filter(name => !names.has(name) && !measured.includes(name))).toEqual([]);
});

test("row labels take Foundry's label colour again when the theme changes", async () => {
  const app = openSheet();
  app.form.closest(".application").insertAdjacentHTML("beforeend", '<div class="form-group"><label style="color: rgb(200, 180, 160)">Core</label></div>');
  const core = app.form.closest(".application").querySelector(".form-group > label:last-of-type"), section = drawSection(app, kit.ui.row("A", "", kit.ui.number("a", 1)));
  const colour = () => section.style.getPropertyValue("--pk-label-colour");
  expect(colour()).toBe("rgb(200, 180, 160)");
  core.style.color = "rgb(20, 20, 20)";
  document.body.classList.toggle("theme-light");
  await Promise.resolve();
  expect(colour()).toBe("rgb(20, 20, 20)");
  document.body.classList.toggle("theme-light");
});
