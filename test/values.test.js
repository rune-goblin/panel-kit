import { expect, test } from "vitest";
import { drawSection, field, kit, openSheet } from "./panel.js";

test("a colour set from the preview shows in the sheet's swatch", () => {
  const sheet = openSheet(), section = drawSection(sheet, kit.ui.row("Tint", "", kit.ui.colour("tint", "#112233")));
  const control = kit.preview.define({}).bind(sheet, { root: section });
  control.setRaw("tint", "#aabbcc");
  expect([field(section, "tint").value, section.querySelector('input[type="color"]').value]).toEqual(["#aabbcc", "#aabbcc"]);
});
