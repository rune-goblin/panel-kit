import { deepFreeze } from "./freeze.js";
import { blank, clamp, isNum } from "./numbers.js";
import { same } from "./paths.js";

/** @import { Context, Schema, Setting, Shown, Stored } from "./schema" */

/** @typedef {Omit<Shown, "min" | "max" | "unit" | "choices" | "default" | "state"> & { min?: number, max?: number, unit?: string, choices?: readonly unknown[], default: unknown, state: import("./schema").RowState }} Facts */

/** A schema, checked and frozen. @template {Schema<any>} S @param {S} schema @returns {S} */
export function defineSchema(schema) {
  const keys = new Set();
  for (const { key } of schema.settings) {
    if (keys.has(key)) throw new Error(`${schema.module} | two settings have the key "${key}"`);
    keys.add(key);
  }
  for (const { key, stored, shown } of schema.settings) {
    if (shown?.pair && !keys.has(shown.pair.key)) throw new Error(`${schema.module} | "${key}" pairs with "${shown.pair.key}", which is no setting`);
    if (!blank(stored.default) && !same(accepted(stored, stored.default), stored.default)) throw new Error(`${schema.module} | the default of "${key}" is a value its store refuses`);
  }
  return deepFreeze(schema);
}
/** @param {Schema<any>} schema @returns {Map<string, Setting<any, any>>} */
export const settingsByName = schema => new Map(schema.settings.map(setting => [schema.name(setting.key), setting]));

/** @type {Record<string, (stored: Stored<any>, raw: any) => unknown>} */
const ACCEPT = {
  number: ({ min = -Infinity, max = Infinity, zeroIsNone }, raw) => {
    if (!isNum(raw) || (zeroIsNone && Number(raw) === 0)) return null;
    return clamp(Number(raw), min, max);
  },
  boolean: (_, raw) => (typeof raw === "boolean" ? raw : null),
  choice: ({ choices }, raw) => (!choices || choices.includes(raw) ? raw : null),
  list: (_, raw) => (Array.isArray(raw) ? raw : null),
  object: (_, raw) => (typeof raw === "object" ? raw : null)
};
/** A raw value as the store takes it: a number within its limits, and null for a blank or a value of another kind. @param {Stored<any>} stored @param {unknown} raw */
export function accepted(stored, raw) {
  if (blank(raw)) return null;
  return ACCEPT[stored.kind]?.(stored, raw) ?? (stored.kind in ACCEPT ? null : String(raw));
}

/** A stored value in force: a blank, or a value the store refuses, follows the default. @param {Stored<any>} stored @param {unknown} raw */
export const storedValue = (stored, raw) => accepted(stored, raw) ?? stored.default;

/** @param {any} fact @param {Context<any>} ctx @returns {any} */
const resolve = (fact, ctx) => (typeof fact === "function" ? fact(ctx) : fact);

/** What a blank field stands for: its shown default, else its stored one. @param {Setting<any, any>} setting @param {Context<any>} ctx */
function defaultOf({ stored, shown }, ctx) {
  const dflt = resolve(shown?.default, ctx);
  return dflt === undefined ? stored.default : dflt;
}

/**
 * What shown facts are worked out from. `read` answers a field's own value by name. A name in no schema has no default.
 * @param {readonly Schema<any>[]} schemas @param {(name: string) => unknown} read @param {Record<string, any>} [facts] @returns {Context<any>}
 */
export function contextOf(schemas, read, facts = {}) {
  const settings = new Map(schemas.flatMap(schema => [...settingsByName(schema)]));
  /** @type {Context<any>} */
  const ctx = {
    facts,
    get: name => {
      const v = read(name);
      return blank(v) ? null : v;
    },
    inForce: name => {
      const own = ctx.get(name), setting = settings.get(name);
      return own === null && setting ? defaultOf(setting, ctx) : own;
    }
  };
  return ctx;
}

/** A setting's shown facts now, each worked out; null for a setting with no row. @param {Setting<any, any>} setting @param {Context<any>} ctx @returns {Facts | null} */
export function shownFacts(setting, ctx) {
  const { shown, stored } = setting;
  if (!shown) return null;
  return {
    ...shown,
    min: resolve(shown.min, ctx) ?? stored.min,
    max: resolve(shown.max, ctx) ?? stored.max,
    unit: resolve(shown.unit, ctx),
    choices: resolve(shown.choices, ctx) ?? stored.choices,
    default: defaultOf(setting, ctx),
    state: shown.state?.(ctx) ?? {}
  };
}
