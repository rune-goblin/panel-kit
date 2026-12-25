import { defineFoundryConfig } from "foundry-test";

// A mural beside Penumbra's lights stops Chromium's software renderer.
const GPU = [`--use-angle=${process.platform === "darwin" ? "metal" : "gl"}`, "--ignore-gpu-blocklist", "--enable-gpu"];

export default defineFoundryConfig({
  testDir: "./e2e", timeout: 25_000, maxFailures: 3, reporter: "list", use: { launchOptions: { args: GPU } },
  projects: ["as Foundry has it", "reversed"].map(order => ({ name: `load order ${order}`, use: { order } }))
});
