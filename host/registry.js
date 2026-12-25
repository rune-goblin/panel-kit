import { HOST_CONTRACT, HOST_MINOR, HOST_PATCH } from "./version.js";

/** @import { Contribution, HostCandidate, HostRegistry, Hosts } from "./host" */

/** @type {typeof import("./host").HOST_KEY} */
export const HOST_KEY = "rune-goblin.panel-host.1";

/** @returns {HostRegistry} */
const registry = () => /** @type {any} */ (globalThis)[Symbol.for(HOST_KEY)] ??= { candidates: [], waiting: [] };

/** Offers this copy's host. Call it as the module loads, before any copy asks for the host. @param {() => Hosts} create @param {Partial<HostCandidate>} [version] */
export function offer(create, { minor = HOST_MINOR, patch = HOST_PATCH } = {}) {
  registry().candidates.push({ contract: HOST_CONTRACT, minor, patch, create });
}

/** The one host of the page. The first call builds the newest copy offered, and an older one only where that fails. @returns {Hosts} */
export function hosts() {
  const shared = registry();
  if (shared.chosen) return shared.chosen;
  const newestFirst = [...shared.candidates].sort((a, b) => b.minor - a.minor || b.patch - a.patch);
  for (const { create, minor, patch } of newestFirst) {
    try { shared.chosen = create(); break; }
    catch (error) { console.error(`panel host 1.${minor}.${patch} failed to start`, error); }
  }
  if (!shared.chosen) throw new Error("no copy of the panel kit offers a window host");
  for (const contribution of shared.waiting.splice(0)) shared.chosen.contribute(contribution);
  return shared.chosen;
}

/** Declares a section, at init. It waits until the host is chosen. @param {Contribution<any>} contribution */
export function contribute(contribution) {
  const shared = registry();
  if (shared.chosen) shared.chosen.contribute(contribution); else shared.waiting.push(contribution);
}
