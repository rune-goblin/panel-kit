import { afterEach, expect, test, vi } from "vitest";
import { createKit } from "../components/index.js";

afterEach(() => vi.unstubAllGlobals());
const sheets = () => document.querySelectorAll("#kit-styles-in").length;

test("the style sheet goes in once, and comes back when it was removed", () => {
  const kit = createKit({ prefix: "in" });
  kit.installStyles();
  kit.installStyles();
  expect(sheets()).toBe(1);
  document.getElementById("kit-styles-in").remove();
  kit.installStyles();
  expect(sheets()).toBe(1);
});

test("a start without a page does nothing", () => {
  vi.stubGlobal("document", undefined);
  expect(() => createKit({ prefix: "in" }).installStyles()).not.toThrow();
});
