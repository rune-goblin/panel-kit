import { expect, test } from "vitest";
import { kitCss } from "../components/index.js";

test("every look variable the kit uses is declared, and can be set for all modules at once", () => {
  const css = kitCss("pk"), root = css.match(/:root \{([^\n]*)\}/)[1];
  const declared = [...root.matchAll(/--pk-([\w-]+): var\(--panel-kit-([\w-]+),/g)];
  expect(declared.every(([, own, shared]) => own === shared)).toBe(true);
  const names = new Set(declared.map(([, own]) => own));
  const measured = ["arm", "unit-ch", "unit-gap", "label-colour", "pad-top", "pad-bottom", "pad-x", "window-bg", "window-image", "footer-bg", "pv-panel-w"];
  const used = new Set([...css.matchAll(/var\(--pk-([\w-]+)/g)].map(([, name]) => name));
  expect([...used].filter(name => !names.has(name) && !measured.includes(name))).toEqual([]);
});
