import { expect, test } from "vitest";
import { kit, openSheet } from "./panel.js";

const section = (title, name, value = "") => `<fieldset><legend>${title}</legend><input name="${name}" value="${value}"></fieldset>`;
const left = html => {
  const { element, form } = openSheet();
  form.innerHTML = html;
  kit.compact.removeDuplicateSections(element);
  return [...form.querySelectorAll("[name]")].map(el => `${el.name}=${el.value}`);
};

test("of copies of one section, the newest stays", () => {
  expect(left(section("Tagger", "tags", "old") + section("Tagger", "tags", "older") + section("Tagger", "tags", "new"))).toEqual(["tags=new"]);
});

test("two sections that share a title and hold different fields both stay", () => {
  expect(left(section("Advanced", "one") + section("Advanced", "two"))).toEqual(["one=", "two="]);
});

test("copies among sections that share a title are still removed", () => {
  expect(left(section("Advanced", "one", "old") + section("Advanced", "two") + section("Advanced", "one", "new"))).toEqual(["two=", "one=new"]);
});

test("the same section under another parent stays", () => {
  expect(left(`<div>${section("Tagger", "tags", "a")}</div><div>${section("Tagger", "tags", "b")}</div>`)).toEqual(["tags=a", "tags=b"]);
});
