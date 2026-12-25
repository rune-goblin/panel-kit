// @vitest-environment node
import { expect, test } from "vitest";
import { accepted, contextOf, defineSchema, settingsByName, shownFacts, storedValue } from "../lib/settings.js";
import { deletePath, expand, flatten, overlaps, same } from "../lib/paths.js";

const name = key => `flags.mod.${key}`;
const schemaOf = settings => ({ module: "mod", name, text: key => key, settings });
const mural = defineSchema(schemaOf([
  { key: "rotation", stored: { kind: "number", default: 0, min: -360, max: 360 }, shown: { control: "slider", min: -180, max: 180 } },
  { key: "gap", stored: { kind: "number", default: 0, min: 0, max: 10 }, shown: { control: "slider" } },
  { key: "gapY", stored: { kind: "number", default: null, min: 0 }, shown: { control: "slider", default: ctx => ctx.inForce(name("gap")) } },
  { key: "door", stored: { kind: "choice", default: "swing", choices: ["swing", "slide"] }, shown: { control: "choice", choices: ctx => (ctx.facts.slides ? ["swing", "slide"] : ["swing"]), unit: ctx => ctx.facts.unit,
    state: ctx => ({ dim: !ctx.inForce(name("gap")) && "no gap" }) } },
  { key: "glow", stored: { kind: "number", default: 1 } }
]));
const settings = settingsByName(mural), at = key => settings.get(name(key));
const contextWith = (values, facts) => contextOf([mural], field => values[field], facts);

test("a row may offer less than the store takes", () => {
  const { min, max } = shownFacts(at("rotation"), contextWith({}));
  expect([min, max]).toEqual([-180, 180]);
  expect(accepted(at("rotation").stored, 270)).toBe(270);
});

test("a row with no limits of its own offers the stored ones", () => {
  expect(shownFacts(at("gap"), contextWith({}))).toMatchObject({ min: 0, max: 10 });
});

test("a shown fact may be a function of the values and the window", () => {
  const facts = shownFacts(at("door"), contextWith({ [name("gap")]: 2 }, { slides: false, unit: "ft" }));
  expect(facts).toMatchObject({ choices: ["swing"], unit: "ft", state: { dim: false } });
  expect(shownFacts(at("door"), contextWith({}, { slides: true }))).toMatchObject({ choices: ["swing", "slide"], state: { dim: "no gap" } });
});

test("a blank follows its default, and a shown default wins and follows another field", () => {
  const ctx = contextWith({ [name("gap")]: 4, [name("rotation")]: "" });
  expect([ctx.get(name("rotation")), ctx.inForce(name("rotation"))]).toEqual([null, 0]);
  expect([ctx.get(name("gapY")), ctx.inForce(name("gapY")), shownFacts(at("gapY"), ctx).default]).toEqual([null, 4, 4]);
  expect(contextWith({}).inForce(name("gapY"))).toBe(0);
});

test("a field of no schema has its own value and no default", () => {
  const ctx = contextWith({ light: 20 });
  expect([ctx.inForce("light"), ctx.inForce("sight")]).toEqual([20, null]);
});

test("a setting with no row shows nothing and still has a stored value", () => {
  expect(shownFacts(at("glow"), contextWith({}))).toBe(null);
  expect(storedValue(at("glow").stored, undefined)).toBe(1);
});

test("the store holds a number to its limits and refuses a value of another kind", () => {
  expect([accepted(at("rotation").stored, 900), accepted(at("rotation").stored, "12"), accepted(at("rotation").stored, "Auto")]).toEqual([360, 12, null]);
  expect([storedValue(at("door").stored, "roll"), storedValue(at("door").stored, "slide")]).toEqual(["swing", "slide"]);
  expect(accepted({ kind: "number", default: 3, zeroIsNone: true }, 0)).toBe(null);
  expect(accepted({ kind: "boolean", default: null }, false)).toBe(false);
});

test("a schema with a key twice, a pair with no partner or a default outside its limits is refused", () => {
  const stored = { kind: "number", default: 0 };
  expect(() => defineSchema(schemaOf([{ key: "a", stored }, { key: "a", stored }]))).toThrow('key "a"');
  expect(() => defineSchema(schemaOf([{ key: "x", stored, shown: { control: "pair", pair: { key: "y" } } }]))).toThrow('"y"');
  expect(() => defineSchema(schemaOf([{ key: "a", stored: { kind: "number", default: 5, max: 1 } }]))).toThrow('"a"');
});

test("paths flatten and expand, with a list, an empty object and an operator kept whole", () => {
  class Operator {}
  const operator = new Operator(), tree = { a: { b: 1, c: [1, 2] }, d: {}, e: operator };
  expect(flatten(tree)).toEqual({ "a.b": 1, "a.c": [1, 2], d: {}, e: operator });
  expect(expand(flatten(tree))).toEqual(tree);
});

test("a deleted leaf takes the parents it empties when asked to", () => {
  const tree = { flags: { mod: { a: 1 }, other: { b: 2 } } };
  deletePath(tree, "flags.mod.a", { prune: true });
  expect(tree).toEqual({ flags: { other: { b: 2 } } });
});

test("blanks are alike, and lists compare in order", () => {
  expect([same(null, ""), same(undefined, null), same(false, null), same(0, null), same(0.1 + 0.2, 0.3)]).toEqual([true, true, false, false, true]);
  expect([same([1, 2], [1, 2]), same([1, 2], [2, 1]), same({ a: [1] }, { a: [1] }), same({ a: 1 }, { b: 1 })]).toEqual([true, false, true, false]);
  expect([overlaps("animation", "animation.type"), overlaps("a.b", "a.bc")]).toEqual([true, false]);
});
