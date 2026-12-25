import { afterEach, expect, test } from "vitest";
import { drawSection, kit, openSheet } from "./panel.js";

afterEach(() => kit.menu.close());

test.each([["no items", []], ["nothing", null]])("a section whose items arrive as %s opens no menu", async (name, items) => {
  const sheet = openSheet(), section = drawSection(sheet, kit.ui.row("A", "", kit.ui.number("a", 1, {})));
  kit.menu.attach(section, { fields: () => [...section.querySelectorAll("[name]")], fieldItems: () => [], sectionItems: async () => items });
  const before = document.body.children.length;
  section.querySelector("legend").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  await new Promise(done => setTimeout(done));
  expect(document.body.children.length).toBe(before);
});
