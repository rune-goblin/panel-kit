/**
 * The option that shows a value. A default's option is blank, so a field left alone follows the default, and carries the
 * default's own value in data-stands-for: a saved value equal to the default shows there too.
 * @param {{ options: Iterable<{ value: string, dataset: Record<string, string | undefined> }> }} select @param {string} value
 */
export const optionValue = (select, value) => ([...select.options].some(option => option.dataset.standsFor === value) ? "" : value);
