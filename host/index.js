import { createHosts } from "./hosts.js";
import { hosts, offer } from "./registry.js";

export { SESSION_OPTION } from "../session/index.js";
export { liveLightSheet } from "./light-sheet.js";
export { contribute, HOST_KEY, hosts } from "./registry.js";

/**
 * Call it once as the module loads. `module` is the module's own id, for libWrapper and the console; `words` are its
 * texts for a save that failed and a restore that failed.
 * @param {Parameters<typeof createHosts>[0]} copy
 */
export function offerHost(copy) {
  offer(() => createHosts(copy));
  // Every copy has loaded and every section is declared by then, and no window is open yet.
  Hooks.once("setup", () => { hosts(); });
}
