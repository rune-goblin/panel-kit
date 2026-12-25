/** Calls `run` as `el` changes size, until the signal aborts. */
export function onResize(el, run, signal) {
  if (!el || !globalThis.ResizeObserver) return;
  const observer = new ResizeObserver(run);
  observer.observe(el);
  signal.addEventListener("abort", () => observer.disconnect());
}

/** Calls `run(inView)` as `el` scrolls in and out of view, until the signal aborts. */
export function onVisible(el, run, signal) {
  if (!el || !globalThis.IntersectionObserver) return;
  const observer = new IntersectionObserver(entries => run(entries.some(entry => entry.isIntersecting)));
  observer.observe(el);
  signal.addEventListener("abort", () => observer.disconnect());
}
