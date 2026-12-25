/** A sheet's window element. Foundry's older windows (ApplicationV1) keep it in a jQuery object. */
export function elementOf(app) {
  const element = app?.element;
  return (element?.nodeType ? element : element?.[0]) ?? null;
}
