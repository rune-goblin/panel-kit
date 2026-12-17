#!/usr/bin/env node
// Copies the kit into a module's kit/ folder (panel-kit-sync kit), or with --check
// exits 1 when that folder differs from this installed version.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FILES = ["kit.js", "preview.js", "fx.js", "README.md", "INSTALL.md"];
const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const check = args.includes("--check");
const target = resolve(args.find(a => !a.startsWith("--")) ?? "kit");
const { version } = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));

if (check) {
  const differ = FILES.filter(f => {
    const dest = join(target, f);
    return !existsSync(dest) || !readFileSync(dest).equals(readFileSync(join(here, f)));
  });
  if (differ.length) {
    console.log(`FAIL kit/ differs from panel-kit ${version}: ${differ.join(", ")} (run npm run kit:sync)`);
    process.exit(1);
  }
  console.log(`ok   kit/ matches panel-kit ${version}`);
} else {
  mkdirSync(target, { recursive: true });
  for (const f of FILES) writeFileSync(join(target, f), readFileSync(join(here, f)));
  console.log(`kit/ is now panel-kit ${version}`);
}
