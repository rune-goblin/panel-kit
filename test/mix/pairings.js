/** The last release of each module before the panel kit's host, and the kit it shipped with. */
export const OLD = {
  "wall-profile": { repo: "wall-profile-active", commit: "72c3b3e", kit: null },
  "slow-doors": { repo: "slow-doors", commit: "ed8bf75", kit: "3.0.0" },
  "wall-murals": { repo: "wall-murals", commit: "440f7b0", kit: "3.0.0" },
  penumbra: { repo: "penumbra", commit: "8650ac0", kit: "3.0.0" }
};

/** The port each pairing's Foundry stands on, the modules at their old release, and the modules left out. */
export const PAIRINGS = {
  "all-new": { port: 30011, old: ["penumbra"] },
  "old-wall-profile": { port: 30012, old: ["penumbra", "wall-profile"] },
  "old-wall-murals": { port: 30013, old: ["penumbra", "wall-murals"] },
  "old-slow-doors": { port: 30014, old: ["penumbra", "slow-doors"] },
  "new-wall-murals": { port: 30015, old: ["penumbra", "wall-profile", "slow-doors"] },
  "new-slow-doors": { port: 30016, old: ["penumbra", "wall-profile", "wall-murals"] },
  "new-wall-profile": { port: 30017, old: ["penumbra", "slow-doors", "wall-murals"] },
  "all-old": { port: 30018, old: ["penumbra", "wall-profile", "slow-doors", "wall-murals"] },
  "no-penumbra": { port: 30019, old: [], without: ["penumbra", "wall-murals"] },
  "new-penumbra": { port: 30020, old: [] },
  "new-penumbra-old-wall-profile": { port: 30021, old: ["wall-profile"] },
  "only-new-penumbra": { port: 30022, old: ["wall-profile", "slow-doors", "wall-murals"] }
};
