// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const read = folder => readdirSync(new URL(`../${folder}/`, import.meta.url)).filter(name => !name.endsWith(".d.ts")).map(name => [`${folder}/${name}`, readFileSync(new URL(`../${folder}/${name}`, import.meta.url), "utf8")]);
const bare = code => code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
const importsOf = code => [...bare(code).matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g)].map(([, path]) => path);

test("lib imports only from lib", () => {
  const out = read("lib").flatMap(([file, code]) => importsOf(code).filter(path => !/^\.\/[\w-]+\.js$/.test(path)).map(path => `${file} -> ${path}`));
  expect(out).toEqual([]);
});

test("lib uses no page and no Foundry", () => {
  const banned = /\b(document|window|localStorage|querySelector\w*|classList|addEventListener|HTMLElement|CSS|game|canvas|foundry|Hooks|CONFIG|PIXI|ui)\s*[.(?[]/g;
  expect(read("lib").flatMap(([file, code]) => [...bare(code).matchAll(banned)].map(([hit]) => `${file}: ${hit}`))).toEqual([]);
});

test("lib loads without a page", async () => {
  expect(typeof document).toBe("undefined");
  for (const [file] of read("lib")) await import(`../${file}`);
});

/** What each folder may import, itself aside. They stand in this order, from the bottom up. */
const MAY_IMPORT = {
  foundry: ["lib"],
  session: ["lib", "foundry"],
  components: ["lib"],
  host: ["lib", "foundry", "session", "components"]
};

test.each(Object.entries(MAY_IMPORT))("%s imports only from itself and the folders below it", (folder, below) => {
  const allowed = new RegExp(`^(\\./|\\.\\./(${below.join("|")})/)[\\w-]+\\.js$`);
  const out = read(folder).flatMap(([file, code]) => importsOf(code).filter(path => !allowed.test(path)).map(path => `${file} -> ${path}`));
  expect(out).toEqual([]);
});
