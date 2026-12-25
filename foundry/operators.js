/** Foundry's operators for an update: a value removed outright, and an object replaced where an update would merge it. */
export const operators = {
  remove: () => new foundry.data.operators.ForcedDeletion(),
  /** @param {unknown} value */
  replace: value => foundry.data.operators.ForcedReplacement.create(value)
};
