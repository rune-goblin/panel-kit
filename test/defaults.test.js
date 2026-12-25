import { expect, test } from "vitest";
import { putValue } from "../session/fields.js";
import { drawSection, field, kit, openSheet, type } from "./panel.js";

const words = { fit: "Fit", fit_stretch: "Stretch", fit_cover: "Cover", tint: "Tint" };
const FIELDS = [
  { key: "fit", options: ["stretch", "cover"], default: "stretch" },
  { key: "tint", colour: true, default: "#112233" },
  { key: "size", min: 0, max: 10, step: 1, default: 4, needs: "fit", types: "stretch" }
];
const draw = (values = {}, fields = FIELDS) => drawSection(openSheet(), kit.rows.fields("", values, fields, { text: key => words[key] }));

test("an untouched select and colour save as blank", () => {
  const section = draw();
  expect(["fit", "tint", "size"].map(key => kit.fieldValue(field(section, key)))).toEqual([null, null, null]);
});

test("each choice shows once, and the default's saves as blank", () => {
  const select = field(draw(), "fit");
  expect([...select.options].map(o => [o.textContent, o.value])).toEqual([["Stretch", ""], ["Cover", "cover"]]);
  expect(select.selectedOptions[0].textContent).toBe("Stretch");
});

test("a saved value equal to the default shows as the default's choice, drawn or set later", () => {
  const drawn = field(draw({ fit: "stretch" }), "fit"), set = field(draw({ fit: "cover" }), "fit"), put = field(draw({ fit: "cover" }), "fit");
  kit.setFieldValue(set, "stretch");
  putValue(put, "stretch");
  expect([drawn, set, put].map(select => [select.selectedOptions[0]?.textContent, kit.valueInForce(select)])).toEqual(Array(3).fill(["Stretch", "stretch"]));
});

test("a select with no default offers no blank choice", () => {
  expect([...field(draw({}, [{ key: "fit", options: ["stretch", "cover"] }]), "fit").options]).toHaveLength(2);
});

test("a blank colour shows its default in the swatch", () => {
  const section = draw();
  expect(section.querySelector(".pk-swatch").value).toBe("#112233");
});

test("a swatch and its text box follow each other", () => {
  const section = draw(), swatch = section.querySelector(".pk-swatch");
  type(swatch, "#445566");
  expect(field(section, "tint").value).toBe("#445566");
  type(field(section, "tint"), "");
  expect(swatch.value).toBe("#112233");
});

test("valueInForce reads the default of a blank field", () => {
  const section = draw();
  expect(["fit", "tint", "size"].map(key => kit.valueInForce(field(section, key)))).toEqual(["stretch", "#112233", 4]);
});

test("followSelect takes a blank select as its default", () => {
  const app = openSheet();
  const section = drawSection(app, kit.rows.fields("", {}, FIELDS, { text: key => words[key] }));
  kit.followSelect(app.element, section, '[name="fit"]');
  const row = field(section, "size").closest(".pk-row");
  expect(row.classList.contains("pk-na")).toBe(false);
  type(field(section, "fit"), "cover");
  expect(row.classList.contains("pk-na")).toBe(true);
});
