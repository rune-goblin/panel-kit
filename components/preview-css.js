/** The preview's CSS for one prefix (part of kitCss). @param {string} p */
export function previewCss(p) {
  return `
/* Preview card and window (kit.preview). */
.${p}-pv-placewrap { display: block; min-width: 0; }
.${p}-pv-place { display: grid; grid-template-columns: minmax(150px, 5fr) 7fr; gap: 10px; align-items: start; padding: 2px 0 4px; }
/* Narrow (set by the kit from the card's own width, not a container query: Murals 0.22.0 found Chromium
   sometimes left a container with no width, so the card never drew): the card on top, the rows under it. */
.${p}-pv-place.${p}-pv-place-solo, .${p}-pv-place.${p}-pv-narrow { grid-template-columns: minmax(0, 1fr); }
.${p}-pv-card { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.${p}-pv-side { min-width: 0; }
/* Rows beside the card: the labels' own width, the controls take the rest (the 45% label column left a wide
   gap there). The labels' column stays as wide as the longest label, so the controls still line up. */
.${p}-section .${p}-pv-side.${p}-grid { grid-template-columns: max-content minmax(0, 1fr); column-gap: 10px; }
.${p}-pv-cardstage { position: relative; line-height: 0; align-self: center; max-width: 100%; }
.${p}-pv-card-canvas { display: block; max-width: 100%; image-rendering: pixelated; border-radius: 4px; cursor: grab; touch-action: none; }
.${p}-pv-card-canvas:active, .${p}-pv-canvas:active { cursor: grabbing; }
.${p}-pv-card-canvas:focus-visible, .${p}-pv-canvas:focus-visible { outline: 2px solid var(--color-warm-2, #ee9b3a); outline-offset: -2px; }
.${p}-pv-card-bar { display: flex; align-items: center; gap: 6px; }
.${p}-pv-card-bar button { flex: 0 0 auto; width: 28px; height: 26px; padding: 0; line-height: 1; margin: 0; }
.${p}-pv-card-bar button[hidden] { display: none; }
.${p}-pv-card-bar button[aria-pressed="false"] { opacity: 0.6; }
.${p}-pv-card-size { margin-left: auto; font-size: var(--font-size-12, 12px); opacity: 0.75; white-space: nowrap; font-variant-numeric: tabular-nums; }
.${p}-pv-card-tip { margin: 0; font-size: var(--font-size-11, 11px); opacity: 0.7; line-height: 1.3; }
.${p}-pv-card-note, .${p}-pv-note { position: absolute; left: 6px; right: 6px; bottom: 6px; margin: 0; padding: 3px 7px; border-radius: 3px; background: rgba(0, 0, 0, 0.78); color: var(--color-level-warning, #ee9b3a); font-size: var(--font-size-11, 11px); line-height: 1.3; pointer-events: none; z-index: 2; }
.${p}-pv-card-note[hidden], .${p}-pv-note[hidden] { display: none; }
.${p}-pv-card-canvas { min-height: 48px; }
.${p}-pv-dims { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; font-family: var(--font-body, Signika, sans-serif); }
.${p}-pv-dims text { font-size: 14px; font-weight: 600; dominant-baseline: central; text-anchor: middle; }
.${p}-pv-chip { position: absolute; left: 6px; top: 6px; padding: 2px 7px; border-radius: 3px; background: rgba(0, 0, 0, 0.8); color: #fff; font-size: var(--font-size-12, 12px); line-height: 1.4; pointer-events: none; white-space: nowrap; z-index: 2; }
.${p}-pv-chip[hidden] { display: none; }
.${p}-preview-app .window-content { padding: 0; overflow: hidden; display: flex; flex-direction: column; }
.${p}-pv { flex: 1; min-height: 0; display: flex; flex-direction: column; container-type: inline-size; }
.${p}-pv-bar { display: flex; align-items: center; gap: 6px; padding: 6px 8px; flex-wrap: wrap; border-bottom: 1px solid var(--color-border, rgba(0,0,0,0.4)); }
.${p}-pv-bar button { flex: 0 0 auto; width: auto; height: 24px; line-height: 22px; margin: 0; padding: 0 7px; font-size: var(--font-size-12, 12px); display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.${p}-pv-bar button[hidden] { display: none; }
.${p}-pv-bar button[aria-pressed="true"] { box-shadow: inset 0 0 0 1px var(--color-warm-2, #ee9b3a); color: var(--color-warm-2, #ee9b3a); }
.${p}-pv-bar button[aria-pressed="false"] { opacity: 0.7; }
.${p}-pv-seg { display: inline-flex; }
.${p}-pv-seg > button:first-child { border-top-right-radius: 0; border-bottom-right-radius: 0; }
.${p}-pv-seg > button:last-child { border-top-left-radius: 0; border-bottom-left-radius: 0; margin-left: -1px; }
.${p}-pv-sep { width: 1px; height: 18px; background: currentColor; opacity: 0.25; }
.${p}-pv-follow { margin-left: auto; font-size: var(--font-size-12, 12px); opacity: 0.8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 45%; }
.${p}-pv-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 8px var(--${p}-pv-panel-w, 340px); gap: 0 4px; padding: 8px; }
.${p}-pv-split { cursor: col-resize; position: relative; touch-action: none; border-radius: 3px; }
.${p}-pv-split::before { content: ""; position: absolute; left: 3px; top: 0; bottom: 0; width: 2px; border-radius: 1px; background: currentColor; opacity: 0.18; transition: opacity 120ms; }
.${p}-pv-split:hover::before, .${p}-pv-split:focus-visible::before, .${p}-pv-split.${p}-pv-split-on::before { opacity: 0.6; background: var(--color-warm-2, #ee9b3a); }
.${p}-pv-split:focus-visible { outline: none; }
.${p}-pv-body.${p}-pv-solo { grid-template-columns: minmax(0, 1fr); }
.${p}-pv-cardcol { display: flex; flex-direction: column; gap: 4px; min-width: 0; min-height: 0; }
.${p}-pv-area { flex: 1; min-height: 120px; display: flex; align-items: center; justify-content: center; background: #000; border-radius: 4px; overflow: hidden; position: relative; }
.${p}-pv-stage { position: relative; line-height: 0; }
.${p}-pv-canvas { display: block; image-rendering: pixelated; cursor: grab; touch-action: none; }
.${p}-pv-line { display: flex; gap: 10px; align-items: baseline; margin: 0; font-size: var(--font-size-11, 11px); }
.${p}-pv-tip { opacity: 0.7; flex: 1; min-width: 0; }
.${p}-pv-readout, .${p}-pv-size { opacity: 0.8; white-space: nowrap; font-variant-numeric: tabular-nums; }
.${p}-section.${p}-pv-panel { overflow: auto; min-height: 0; margin: 0; padding: 0 2px 0 0; border: 0; --${p}-label-w: 40%;
  display: grid; grid-template-columns: var(--${p}-label-w) minmax(0, 1fr); align-content: start; align-items: center; gap: var(--${p}-row-gap) 0.5rem; }
/* Rows straight in the panel line up as in a kit grid; anything else (sub-groups, notes) spans it. */
.${p}-section.${p}-pv-panel > :not(.${p}-row) { grid-column: 1 / -1; }
.${p}-pv-panel .${p}-sub { margin-top: 6px; }
.${p}-pv-empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; padding: 20px; }
.${p}-pv-empty p { margin: 0; max-width: 340px; }
.${p}-pv-empty .${p}-pv-tip { flex: 0 0 auto; }
@container (max-width: 560px) {
  .${p}-pv-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(160px, 1fr) auto; overflow: auto; }
  .${p}-pv-split { display: none; }
  .${p}-section.${p}-pv-panel { overflow: visible; }
}
`;
}
