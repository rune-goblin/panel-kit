/** An arrow key as steps up (+) or down (−): ten with Shift, 0 for any other key. */
export const arrowSteps = ev => ({ ArrowUp: 1, ArrowDown: -1 }[ev.key] ?? 0) * (ev.shiftKey ? 10 : 1);
