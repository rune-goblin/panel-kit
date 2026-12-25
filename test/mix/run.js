// npm run test:mix [pairing…]: each pairing of old and new releases in a Foundry of its own, three at a time.

import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { OLD, PAIRINGS } from "./pairings.js";

const HERE = dirname(fileURLToPath(import.meta.url)), KIT = resolve(HERE, "../.."), SIBLINGS = resolve(KIT, "..");
const REAL = process.env.FOUNDRY_DATA ?? join(homedir(), "Library/Application Support/FoundryVTT/Data");
const AT_ONCE = 3;

/** A commit's files, unpacked once. */
function unpack(repo, commit, to) {
  mkdirSync(to, { recursive: true });
  execFileSync("tar", ["-x", "-C", to], { input: execFileSync("git", ["-C", repo, "archive", commit], { maxBuffer: 2 ** 30 }) });
}

function oldRelease(id) {
  const { repo, commit, kit } = OLD[id], folder = join(HERE, "old", `${id}-${commit}`);
  if (existsSync(folder)) return folder;
  unpack(join(SIBLINGS, repo), commit, folder);
  if (kit) unpack(KIT, kit, join(folder, "node_modules/panel-kit"));
  return folder;
}

const clone = (from, to) => execFileSync("cp", [...(process.platform === "darwin" ? ["-c"] : []), "-R", from, to]);

function build(name) {
  const { old, without = [] } = PAIRINGS[name], home = join(HERE, "runs", name), data = join(home, "source", "Data");
  rmSync(home, { recursive: true, force: true });
  for (const folder of ["modules", "systems", "worlds"]) mkdirSync(join(data, folder), { recursive: true });
  clone(join(REAL, "systems/worldbuilding"), join(data, "systems"));
  clone(join(REAL, "worlds/foundry-test"), join(data, "worlds"));
  clone(join(REAL, "modules/lib-wrapper"), join(data, "modules"));
  symlinkSync(join(REAL, "../Config"), join(home, "source", "Config"));
  for (const [id, { repo }] of Object.entries(OLD)) if (!without.includes(id)) symlinkSync(old.includes(id) ? oldRelease(id) : join(SIBLINGS, repo), join(data, "modules", id));
  for (const file of ["module.json", "playwright.config.js", "pairings.js"]) clone(join(HERE, file), join(home, file));
  clone(join(HERE, "e2e"), join(home, "e2e"));
  writeFileSync(join(home, "package.json"), '{ "type": "module" }\n');
  return { home, data };
}

/** Runs a command, and says each line as it comes under the pairing's name. */
const run = (name, command, args, options) => new Promise(done => {
  const child = spawn(command, args, options);
  for (const stream of [child.stdout, child.stderr]) createInterface({ input: stream }).on("line", line => line.trim() && console.log(`${name} | ${line}`));
  // Foundry holds the output open after its test is over.
  child.on("exit", done);
});

async function test(name) {
  const { home, data } = build(name), bin = join(KIT, "node_modules/.bin");
  const options = { cwd: home, env: { ...process.env, FOUNDRY_DATA: data, TEST_FOUNDRY_PORT: String(PAIRINGS[name].port), PAIRING: name } };
  const code = await run(name, join(bin, "playwright"), ["test"], options);
  await run(name, join(bin, "foundry-test"), ["stop"], options);
  return code === 0;
}

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(PAIRINGS);
const unknown = names.filter(name => !PAIRINGS[name]);
if (unknown.length) throw new Error(`No pairing ${unknown.join(", ")}. There are: ${Object.keys(PAIRINGS).join(", ")}`);

for (const id of Object.keys(OLD)) oldRelease(id);
const waiting = [...names], failed = [];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let name; (name = waiting.shift());) if (!(await test(name))) failed.push(name);
}));
console.log(failed.length ? `\nFailed: ${failed.join(", ")}` : `\nEvery pairing passed: ${names.join(", ")}`);
process.exitCode = failed.length ? 1 : 0;
