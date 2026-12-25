import { expect, test } from "vitest";
import { drawSection, field, kit, openSheet, type } from "./panel.js";

test("a row stays dimmed until every reason has gone", () => {
  const section = drawSection(openSheet(), kit.ui.row("A", "", kit.ui.number("a", 0)) + kit.ui.row("B", "", kit.ui.number("b", 1), { needs: "a" }));
  const row = field(section, "b").closest(".pk-row"), dimmed = () => row.classList.contains("pk-na");
  kit.dim(row, "door", true);
  type(field(section, "a"), "2");
  expect(dimmed()).toBe(true);
  kit.dim(row, "door", false);
  expect(dimmed()).toBe(false);
  type(field(section, "a"), "0");
  expect(dimmed()).toBe(true);
});
