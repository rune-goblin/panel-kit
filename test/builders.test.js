import { expect, test } from "vitest";
import { drawSection, field, kit, openSheet } from "./panel.js";

const { ui } = kit;
const NASTY = `<b title="x">&'`;
const drawn = html => { document.body.innerHTML = html; return document.body; };

test("every builder escapes its words", () => {
  const html = [
    ui.legend(NASTY, { hint: NASTY, toggle: { name: NASTY, hint: NASTY } }), ui.sub("k", NASTY, "", { hint: NASTY, note: NASTY }),
    ui.row(NASTY, NASTY, ui.select(NASTY, NASTY, [[NASTY, NASTY]])), ui.number(NASTY, NASTY, { unit: NASTY, placeholder: NASTY }),
    ui.pair([NASTY, ""], [NASTY, ""], { link: true, linkHint: NASTY, labels: [NASTY, NASTY] }), ui.range(NASTY, 1, { min: 0, max: 2, step: 1, unit: NASTY, ends: [NASTY, NASTY] }),
    ui.range(NASTY, 1, { min: 0, max: 2, step: 1, unit: NASTY, curve: { mid: 0.5 } }), ui.colour(NASTY, NASTY), ui.file(NASTY, NASTY), ui.text(NASTY, NASTY),
    ui.checkbox(NASTY, true), ui.button(NASTY, { hint: NASTY, icon: NASTY }), ui.note(NASTY, { icon: NASTY })
  ].join("");
  expect(drawn(html).querySelectorAll("b")).toHaveLength(0);
  expect(document.querySelector(".pk-note").textContent).toBe(NASTY);
});

test("a hint stays plain words once Foundry renders its tooltip as HTML", () => {
  const tooltip = drawn(ui.row("A", NASTY, "")).querySelector(".pk-help").dataset.tooltip;
  expect(drawn(tooltip).textContent).toBe(NASTY);
});

test("raw lets markup through", () => {
  expect(drawn(ui.note(kit.raw("<b>bold</b>"))).querySelector("b").textContent).toBe("bold");
});

test("section builds a fieldset that folds from its legend", () => {
  const app = openSheet(), section = ui.section("pk:s", "Title", ui.grid(""), { cls: "mine", toggle: { name: "on", checked: false } });
  app.form.append(section);
  ui.finish(app, section);
  expect(section.matches("fieldset.pk-section.mine.pk-off")).toBe(true);
  section.querySelector("legend").click();
  expect(section.classList.contains("pk-collapsed")).toBe(true);
  field(section, "on").click();
  expect(section.classList.contains("pk-off")).toBe(false);
});

test("a tick and a file come from field descriptions", () => {
  const body = drawn(kit.rows.fields("", { b: false }, [{ key: "a", tick: true, default: true }, { key: "b", tick: true, default: true }, { key: "c", file: true, placeholder: "none" }]));
  expect([field(body, "a").checked, field(body, "b").checked, field(body, "c").placeholder]).toEqual([true, false, "none"]);
});

test("a unit follows its box directly, and the box keeps clear of it", () => {
  const section = drawSection(openSheet(), [
    ui.row("A", "", ui.number("a", 1, { unit: "ft", after: ui.button("Go") })), ui.row("B", "", ui.range("b", 1, { min: 0, max: 2, step: 1, unit: "ft" })),
    ui.row("C", "", ui.dial("c", 1)), ui.row("D", "", ui.number("d", 1))
  ].join(""));
  const boxes = ["a", "b", "c", "d"].map(name => section.querySelector(`[name="${name}"]`));
  expect(boxes.map(box => [box.nextElementSibling.textContent, box.parentElement.style.getPropertyValue("--pk-unit-ch")])).toEqual([["ft", "2.8"], ["ft", "2.8"], ["°", "1.8"], ["", ""]]);
});
