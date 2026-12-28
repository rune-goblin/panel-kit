import { foldCss } from "./folds.js";
import { previewCss } from "./preview-css.js";
import { KIT_REVISION, KIT_VERSION } from "./version.js";

/** The kit's CSS for one prefix (injected by installStyles; also handy for tests). @param {string} p */
export function kitCss(p) {
  const s = `.${p}-section`;
  const app = `.application.${p}-compact`;
  return `
/* Panel kit v${KIT_VERSION} (rev ${KIT_REVISION}) (${p}) */
${s} { margin: var(--${p}-section-margin) 0 0; padding: 0.2rem 0.6rem 0.4rem; gap: 0.25rem; flex-shrink: 0; display: flex; flex-direction: column; }
${s}:has(> legend), ${app} fieldset:has(> legend) { padding: calc(var(--${p}-group-gap) + 2px) 14px 10px; }
${s} > legend { font-size: var(--${p}-title-size); font-weight: 600; color: var(--color-text-emphatic, inherit); padding: 0 0.3rem; margin-left: var(--${p}-title-indent); line-height: var(--${p}-title-lh); cursor: pointer; user-select: none; }
${s} .${p}-icon { margin-right: 0.35em; opacity: 0.8; }
${s} .${p}-grid { display: grid; grid-template-columns: var(--${p}-label-w) minmax(0, 1fr); align-items: center; gap: var(--${p}-row-gap) 0.5rem; }
${s} .${p}-row { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; min-height: var(--${p}-ctl-h); transition: opacity 120ms; }
${s} .${p}-label { font-weight: 700; line-height: var(--${p}-ctl-h); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-transform: capitalize; color: var(--${p}-label-colour, var(--color-form-label, inherit)); }
${s} .${p}-row > select.${p}-span { height: var(--${p}-ctl-h); }
${s} .${p}-row > :is(input:not([type="checkbox"]):not([type="range"]), select) { height: var(--${p}-ctl-h); padding-block: 0; }
${s} .${p}-row > input[type="range"] { width: 100%; margin: 0; }
${s} .${p}-row > input[type="checkbox"] { justify-self: start; margin: 0; }
.form-fields > .${p}-slide { flex: 1; }   /* ui.range in one of Foundry's own rows */
:is(${s}, .form-fields) .${p}-slide, ${s} .${p}-field { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
:is(${s}, .form-fields) .${p}-slide > .${p}-slider { flex: 1; min-width: 0; margin: 0; }
:is(${s}, .form-fields) .${p}-slide > .${p}-slide-num { flex: 0 0 var(--${p}-num-w); width: var(--${p}-num-w); height: var(--${p}-ctl-h); padding-block: 0; text-align: right; }
${s} .${p}-field > input { flex: 1; min-width: 0; height: var(--${p}-ctl-h); padding-block: 0; }
${s} .${p}-field > file-picker { flex: 1; min-width: 0; }
:is(${s}, .form-fields) .${p}-slide > .${p}-slider { height: var(--${p}-ctl-h); }
/* The look, for every module at once: set --panel-kit-<name> on :root; for one module, --<prefix>-<name>. */
:root { --${p}-unit-w: var(--panel-kit-unit-w, 1.9rem); --${p}-num-w: var(--panel-kit-num-w, calc(4.2em + 0.4rem + var(--${p}-unit-w))); --${p}-ctl-h: var(--panel-kit-ctl-h, 22px); --${p}-dial-size: var(--panel-kit-dial-size, calc(2 * var(--${p}-ctl-h) + var(--${p}-row-gap) - 4px)); --${p}-row-gap: var(--panel-kit-row-gap, 4px); --${p}-label-w: var(--panel-kit-label-w, 45%); --${p}-section-gap: var(--panel-kit-section-gap, 4px); --${p}-section-margin: var(--panel-kit-section-margin, 0px); --${p}-title-lh: var(--panel-kit-title-lh, 1.2); --${p}-title-size: var(--panel-kit-title-size, calc(var(--font-size-14, 14px) + 2px)); --${p}-title-indent: var(--panel-kit-title-indent, 0.9em); --${p}-setting-line-gap: var(--panel-kit-setting-line-gap, 7px); --${p}-setting-gap: var(--panel-kit-setting-gap, 16px); --${p}-sub-indent: var(--panel-kit-sub-indent, 0.9em); --${p}-group-gap: var(--panel-kit-group-gap, 6px); --${p}-sub-row-indent: var(--panel-kit-sub-row-indent, 20px); --${p}-dim: var(--panel-kit-dim, 0.7); --${p}-muted: var(--panel-kit-muted, 0.75); --${p}-surface: var(--panel-kit-surface, var(--color-cool-5, #1d1f24)); --${p}-line: var(--panel-kit-line, var(--color-border-light-2, rgba(128, 128, 128, 0.35))); --${p}-warning: var(--panel-kit-warning, var(--color-level-warning, #ee9b3a)); }
${s} .${p}-readout { white-space: nowrap; font-variant-numeric: tabular-nums; font-size: 0.9em; opacity: var(--${p}-muted); }
${s} .${p}-slide > .${p}-end { flex: 0 0 auto; font-size: 0.85em; opacity: 0.7; white-space: nowrap; }
${s} .${p}-row[hidden] { display: none; }
${s} .${p}-note { margin: 0.15rem 0 0; font-size: 0.9em; opacity: var(--${p}-muted); line-height: 1.3; }
${s} .${p}-note i { margin-right: 0.35em; }
${s} .${p}-actions { display: flex; justify-content: flex-end; gap: 0.4rem; margin-top: 0.2rem; }
${s} .${p}-actions button { flex: 0 0 auto; width: auto; height: var(--${p}-ctl-h); line-height: calc(var(--${p}-ctl-h) - 2px); padding: 0 0.6rem; margin: 0; }
${s} .${p}-actions button i { margin-right: 0.35em; }
.${p}-na { opacity: var(--${p}-dim); transition: opacity 120ms; }
.${p}-na .${p}-na { opacity: 1; }
${s}.${p}-na { opacity: 1; }
${s}.${p}-na > :not(legend):not(.${p}-note) { opacity: var(--${p}-dim); }
${s}.${p}-collapsed { padding-bottom: 0; border-bottom-color: transparent; border-left-color: transparent; border-right-color: transparent; }
${s}.${p}-collapsed > :not(legend) { display: none !important; }
${s}:first-child { margin-top: 0.1rem; }

${s} .${p}-field > input.${p}-swatch { flex: 0 0 2.2em; width: 2.2em; height: var(--${p}-ctl-h); padding: 0; }
${s} .${p}-field > button { flex: 0 0 auto; width: auto; height: var(--${p}-ctl-h); line-height: 1; margin: 0; }
:is(.theme-light .application:not(.theme-dark), .application.theme-light) { --${p}-warning: var(--panel-kit-warning, #864300); }   /* Foundry's orange is too faint on parchment */
${s} .${p}-note.${p}-note-warning { color: var(--${p}-warning); opacity: 1; }
${foldCss(p)}/* Sub-groups (ui.sub), the legend's on/off box (ui.legend), handed-over parts (handOver). */
${s} .${p}-sub { display: flex; flex-direction: column; gap: var(--${p}-row-gap); transition: opacity 120ms; }
${s} .${p}-sub[hidden] { display: none !important; }
${s} .${p}-sub-head { display: flex; align-items: baseline; gap: 4px; font-size: inherit; font-weight: 700; margin: 0; cursor: pointer; user-select: none; }
${s} .${p}-sub-head > .${p}-help { margin-left: 0; }
${s} :not(legend) + .${p}-sub { margin-top: calc(var(--${p}-group-gap) + 3px - var(--${p}-row-gap)); }
${s} :is(.${p}-sub, .${p}-row, .${p}-grid) + .${p}-sub { padding-top: calc(var(--${p}-group-gap) + 3px); border-top: 1px solid var(--${p}-line); }
${s} .${p}-sub.${p}-collapsed + .${p}-sub { margin-top: calc(var(--${p}-group-gap) - var(--${p}-row-gap)); padding-top: var(--${p}-group-gap); }   /* folded groups read as a list */
.application[class*="-compact"] { --${p}-group-gap: var(--panel-kit-group-gap, 4px); }   /* whichever module made the window compact */
/* A row with rows of its own under it, and the row after them, stand clear of what is above. */
${s} .${p}-row:not(.${p}-row-sub, :first-child):is(:has(+ .${p}-row-sub), .${p}-row-sub + *) { margin-top: var(--${p}-group-gap); }
${s} .${p}-sub-head > .${p}-chev { flex: 0 0 10px; margin: 0; text-align: center; }
/* What a sub-group holds starts 6px past its title's text: the arrow (10px), its gap (4px) and 6px. */
${s} .${p}-sub .${p}-label, ${s} .${p}-sub > .${p}-note, ${s} .${p}-sub .${p}-pv-place { padding-left: var(--${p}-sub-row-indent); }
${s} .${p}-sub .${p}-row.${p}-row-sub.${p}-row-sub > .${p}-label { padding-left: calc(var(--${p}-sub-row-indent) + var(--${p}-sub-indent)); }
${s} .${p}-sub .${p}-pv-side.${p}-pv-side .${p}-label { padding-left: 0; }
${s} .${p}-sub .${p}-pv-side.${p}-pv-side .${p}-row.${p}-row-sub > .${p}-label { padding-left: var(--${p}-sub-indent); }
${s} .${p}-sub-note { margin-left: auto; font-weight: 400; font-size: 0.92em; opacity: 0.7; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
${s} .${p}-sub.${p}-collapsed > :not(.${p}-sub-head) { display: none !important; }
${s}:is(.${p}-off, .${p}-na) .${p}-na, ${s} .${p}-sub.${p}-na .${p}-row.${p}-na, ${s} .${p}-sub.${p}-na .${p}-sub.${p}-na { opacity: 1; }   /* dimmed once, as a whole */
${s} > legend:has(> .${p}-legend-toggle) { display: flex; align-items: center; gap: 0.35em; min-height: 22px; }
/* The font's capitals stand 1px above the middle of their line: the title comes down to its box, its arrow and the rule. */
${s}${s} > legend:has(> .${p}-legend-toggle) { box-sizing: border-box; padding-top: 2px; }
${s}${s} > legend:has(> .${p}-legend-toggle) > :is(.${p}-chev, .${p}-legend-toggle) { margin-top: -2px; }
${s} > legend > .${p}-legend-toggle { margin: 0; flex: 0 0 auto; }
${s}.${p}-off > :not(legend):not(.${p}-sub) { opacity: var(--${p}-dim); transition: opacity 120ms; }
/* A dimmed sub-group keeps its title brighter than its rows, so the title still reads at a glance. */
${s} .${p}-sub.${p}-na, ${s}.${p}-off > .${p}-sub { opacity: 1; }
${s} .${p}-sub.${p}-na > :not(.${p}-sub-head), ${s}.${p}-off > .${p}-sub > :not(.${p}-sub-head) { opacity: var(--${p}-dim); transition: opacity 120ms; }
${s} .${p}-sub.${p}-na > .${p}-sub-head, ${s}.${p}-off > .${p}-sub > .${p}-sub-head { opacity: var(--${p}-muted); transition: opacity 120ms; }
.${p}-handed > .${p}-grid { opacity: var(--${p}-dim); }
/* A slider's track keeps one shade: what holds a slider fades around it, piece by piece, and the slider fades only its handle. */
:is(.${p}-na:not(${s}, .${p}-sub), ${s}.${p}-na > :not(legend):not(.${p}-note), ${s}.${p}-off > :not(legend):not(.${p}-sub), ${s} .${p}-sub.${p}-na > :not(.${p}-sub-head), ${s}.${p}-off > .${p}-sub > :not(.${p}-sub-head), .${p}-handed > .${p}-grid):has(input[type="range"]):has(input[type="range"]) { opacity: 1; }
:is(:is(.${p}-na:not(${s}, .${p}-sub), ${s}.${p}-na > :not(legend):not(.${p}-note), ${s}.${p}-off > :not(legend):not(.${p}-sub), ${s} .${p}-sub.${p}-na > :not(.${p}-sub-head), ${s}.${p}-off > .${p}-sub > :not(.${p}-sub-head), .${p}-handed > .${p}-grid), :is(.${p}-na:not(${s}, .${p}-sub), ${s}.${p}-na > :not(legend):not(.${p}-note), ${s}.${p}-off > :not(legend):not(.${p}-sub), ${s} .${p}-sub.${p}-na > :not(.${p}-sub-head), ${s}.${p}-off > .${p}-sub > :not(.${p}-sub-head), .${p}-handed > .${p}-grid) *):has(input[type="range"]) > :not(input[type="range"]):not(:has(input[type="range"])) { opacity: var(--${p}-dim); }
:is(.${p}-na:not(${s}, .${p}-sub), ${s}.${p}-na > :not(legend):not(.${p}-note), ${s}.${p}-off > :not(legend):not(.${p}-sub), ${s} .${p}-sub.${p}-na > :not(.${p}-sub-head), ${s}.${p}-off > .${p}-sub > :not(.${p}-sub-head), .${p}-handed > .${p}-grid) input[type="range"]::-webkit-slider-thumb { border-color: color-mix(in srgb, var(--range-thumb-border-color) calc(var(--${p}-dim) * 100%), transparent); }
:is(.${p}-na:not(${s}, .${p}-sub), ${s}.${p}-na > :not(legend):not(.${p}-note), ${s}.${p}-off > :not(legend):not(.${p}-sub), ${s} .${p}-sub.${p}-na > :not(.${p}-sub-head), ${s}.${p}-off > .${p}-sub > :not(.${p}-sub-head), .${p}-handed > .${p}-grid) input[type="range"]::-moz-range-thumb { border-color: color-mix(in srgb, var(--range-thumb-border-color) calc(var(--${p}-dim) * 100%), transparent); }
/* Grey edges mean locked; a faded orange handle still moves. */
input:is(.${p}-slider, .${p}-wslider):disabled { opacity: 1; filter: none; --range-thumb-border-color: #808080; --range-track-color: var(--color-cool-4); --range-track-border-color: transparent; }
:is(.theme-light .application:not(.theme-dark), .application.theme-light) input:is(.${p}-slider, .${p}-wslider):disabled { --range-track-color: rgb(0 0 0 / 0.1); --range-track-border-color: var(--color-dark-6); }   /* Foundry's own track colours, which it changes on a locked input */
.${p}-handed-note { margin: 0.1rem 0 0; font-size: 0.9em; font-style: italic; opacity: var(--${p}-muted); line-height: 1.3; }
.${p}-help { font-size: 0.8em; margin-left: 0.3em; opacity: 0.8; cursor: help; }

/* Game Settings (settings.compact): this module's rows: a title line, one line of description under it.
   The kit owns the row's layout outright (a grid, its height from its content): Foundry v14 holds its rows to one
   line's height, so a second line spilled into the next row. Tripled class: above Foundry's own page rules.
   The spacing is !important. Something in the settings window (Foundry's or another module's rules, applied
   after the first click) took the rows back to Foundry's spacing, so the page changed as soon as it was touched. */
.form-group.${p}-setting.${p}-setting.${p}-setting { --input-height: var(--${p}-ctl-h) !important; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); grid-template-rows: auto; grid-auto-rows: auto; column-gap: 0.5rem !important; row-gap: 0 !important; gap: 0 0.5rem !important; align-items: center; height: auto !important; max-height: none !important; min-height: var(--${p}-ctl-h) !important; margin: 0 !important; padding: 0 !important; overflow: visible; line-height: normal; }
.form-group.${p}-setting.${p}-setting.${p}-setting > label { grid-column: 1; grid-row: 1; display: flex; align-items: baseline; min-width: 0; margin: 0 !important; padding: 0 !important; min-height: 0 !important; line-height: var(--${p}-ctl-h) !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.form-group.${p}-setting.${p}-setting.${p}-setting > :not(label):not(p.hint) { grid-column: 2; grid-row: 1; min-width: 0; margin-block: 0 !important; min-height: 0 !important; }
.form-group.${p}-setting > label > .${p}-help { flex: 0 0 auto; }
.form-group.${p}-setting.${p}-setting.${p}-setting > p.hint.${p}-setting-short { grid-column: 1 / -1; grid-row: 2; display: block; position: static; min-width: 0; height: auto; margin: var(--${p}-setting-line-gap) 0 0 !important; padding: 0 !important; line-height: 1.25 !important; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.form-group.${p}-setting.${p}-setting.${p}-setting > p.hint.${p}-hint-tip, .form-group.${p}-setting p.hint.${p}-hint-tip { display: none; }
.form-group.${p}-setting :is(input:not([type="checkbox"]):not([type="range"]), select:not([multiple])) { height: var(--${p}-ctl-h); padding-block: 0; }
/* Between settings: on a page holding only this module's rows. (Doubled class: above Foundry's own page rules.) */
.${p}-settings-page.${p}-settings-page { row-gap: var(--${p}-setting-gap) !important; gap: var(--${p}-setting-gap) !important; }
.${p}-help:hover { opacity: 1; }
/* A setting that tunes the one above it sits in a little; X / Y pairs with a link button. */
${s} .${p}-row.${p}-row-sub > .${p}-label, .${p}-row.${p}-row-sub > .${p}-label { padding-left: var(--${p}-sub-indent); }
.${p}-pair { display: flex; align-items: center; gap: 4px; min-width: 0; }
.${p}-pair > input { flex: 1 1 0; min-width: 0; width: 100%; height: var(--${p}-ctl-h); padding-block: 0; text-align: center; }
.${p}-pair > .${p}-axis { flex: 0 0 auto; opacity: 0.7; font-size: 0.9em; }
.${p}-pair > .${p}-link { flex: 0 0 26px; width: 26px; height: var(--${p}-ctl-h); padding: 0; margin: 0; line-height: 1; }
.${p}-pair > .${p}-link[aria-pressed="false"] { opacity: 0.6; }

${app} .window-content { padding: 0.5rem 0.75rem; gap: var(--${p}-section-gap); overflow-y: auto; }
${app} .window-content > form, ${app} .standard-form, ${app} .window-content > .standard-form > * { gap: var(--${p}-section-gap); }
${app} fieldset { margin: var(--${p}-section-margin) 0 0; padding: 0.2rem 0.6rem 0.4rem; gap: 0.2rem; }
${app} fieldset > legend, ${app} :is(.${p}-section-head, .panel-section-head) { font-size: var(--${p}-title-size); font-weight: 600; color: var(--color-text-emphatic, inherit); padding: 0 0.3rem; margin: 0; line-height: var(--${p}-title-lh); cursor: pointer; user-select: none; }
${app} fieldset > legend { margin-left: var(--${p}-title-indent); }
${app} fieldset > legend:not(:has(> [class*="-chev"])) { cursor: default; }
${app} .window-content :is(h2, h3, h4):is(.${p}-section-head, .panel-section-head) { font-size: var(--${p}-title-size); font-family: inherit; margin: 0.35rem 0 0.1rem; padding: 0 0 1px; border-bottom-width: 1px; line-height: 1.4; }
${app} .window-content p { margin: 0; }
${app} fieldset.${p}-collapsed { padding-bottom: 0; border-bottom-color: transparent; border-left-color: transparent; border-right-color: transparent; }
${app} fieldset.${p}-collapsed > :not(legend), ${app} .${p}-hidden-by-header { display: none !important; }
${app} .form-group { margin: 0; padding: 0; gap: 0.5rem; line-height: 1.2; min-height: 0; transition: opacity 120ms; }
${app} { --input-height: var(--${p}-ctl-h); }
${app} .window-content .tab.active { row-gap: var(--${p}-section-gap); gap: var(--${p}-section-gap); }
${app} .window-content fieldset { row-gap: var(--${p}-row-gap); gap: var(--${p}-row-gap); }
${app} .window-content .tab.active > * + .form-group, ${app} fieldset > .form-group + .form-group { margin-top: 0; }
${app} .form-group :is(input:not([type="checkbox"]):not([type="range"]), select:not([multiple])) { height: var(--input-height); }
${app} .form-group :is(input:not([type="checkbox"]):not([type="range"]), select:not([multiple])) { padding-block: 0; }
${app} .form-group { min-height: var(--input-height); }
${app} .window-content :is(fieldset, .form-group, ${s}, .tab) { flex-shrink: 0; }
${app} .form-group > label { line-height: var(--input-height); }
${app} .form-group .form-fields { gap: 0.3rem; }
/* One control column: Foundry's labels take the kit's label width, so its boxes, sliders and tick boxes start where the kit's do. */
${app} .form-group:not(.stacked) > label { flex: 0 0 var(--${p}-label-w); max-width: var(--${p}-label-w); min-width: 0; }
${app} .form-group:not(.stacked) > .form-fields { flex: 1 1 0; min-width: 0; }
${app} .form-group:not(.stacked) > .form-fields:has(> input[type="checkbox"]:only-child) { justify-content: flex-start; }
${app} .form-group:not(.stacked) > .form-fields > input[type="checkbox"]:only-child,
${app} .form-group:not(.stacked) > input[type="checkbox"] { flex: 0 0 auto; margin: 0; }
${app} .form-group:not(.stacked) > label + input[type="checkbox"] { margin-right: auto; }
${app} p.hint.${p}-hint-tip { display: none; }

/* Pinned footer (compact.pinFooter): the submit row stays at the bottom while the rest scrolls under it. */
.application.${p}-pinned-footer .window-content > :is(footer, .form-footer) {
  position: sticky; bottom: calc(-1 * var(--${p}-pad-bottom, 8px)); z-index: 2; flex-shrink: 0;
  margin: 0 calc(-1 * var(--${p}-pad-x, 12px)) calc(-1 * var(--${p}-pad-bottom, 8px));
  padding: 0.4rem var(--${p}-pad-x, 12px) var(--${p}-pad-bottom, 8px);
  background: var(--${p}-window-image, none) var(--${p}-window-bg, var(--${p}-footer-bg, var(--${p}-surface)));
  border-top: 1px solid var(--${p}-line);
}
/* Pinned top block (compact.pinTop): one sticky block over the scroller's top and side padding, in whole pixels. */
.application.${p}-pinned-top .${p}-pin-top {
  position: sticky; top: calc(-1 * var(--${p}-pad-top, 0px)); z-index: 3; flex-shrink: 0;
  display: flex; flex-direction: column; gap: var(--${p}-section-gap);
  margin: calc(-1 * var(--${p}-pad-top, 0px)) calc(-1 * var(--${p}-pad-x, 0px)) 0;
  padding: var(--${p}-pad-top, 0px) var(--${p}-pad-x, 0px) 0;
  background: var(--${p}-window-image, none) var(--${p}-window-bg, var(--${p}-footer-bg, var(--${p}-surface)));
  /* Belt and braces over the scroller's top padding (a scroller whose padding wasn't measured): a shadow in the window colour. */
  box-shadow: 0 calc(-1 * var(--${p}-pad-top, 8px)) 0 0 var(--${p}-window-bg, var(--${p}-footer-bg, var(--${p}-surface)));
}
.application.${p}-pinned-top .${p}-pin-top > :is(nav, fieldset, .form-group, .${p}-section) { position: static; margin: 0; }
/* The scroll bar's room is always kept: no narrowing (and no jump of pinned parts) when one appears. */
.application:is(.${p}-pinned-top, .${p}-pinned-footer) .window-content { scrollbar-gutter: stable; }

/* Foundry's icon stands on its box's own text line, off the middle of its row. With no text line, the box is its icon. */
.application:has(${s}) input[type="checkbox"] { height: calc(var(--checkbox-size) * 0.875); font-size: 0; line-height: 0; }
.application:has(${s}) input[type="checkbox"]::before, .application:has(${s}) input[type="checkbox"]::after { line-height: calc(var(--checkbox-size) * 0.875); }
/* An empty box has a fine edge: Foundry's dark one is a square close to the window's own colour, and its icon's outline is 2px. The edge lies over the icon, which stays, unseen, so a tick moves nothing. Grey edges mean locked. */
.application:has(${s}) input[type="checkbox"]:not(:checked, :indeterminate) { position: relative; --checkbox-background-color: transparent; }
.application:has(${s}) input[type="checkbox"]:not(:checked, :indeterminate)::after { content: ""; position: absolute; left: 0; top: 0; width: calc(var(--checkbox-size) * 0.875); height: calc(var(--checkbox-size) * 0.875); box-sizing: border-box; border: 1px solid var(--color-dark-6); background: rgb(0 0 0 / 0.1); pointer-events: none; }
:is(.theme-dark .application:not(.theme-light), .application.theme-dark):has(${s}) input[type="checkbox"]:not(:checked, :indeterminate)::after { border-color: var(--color-light-5); background: var(--color-cool-4); }
:is(.theme-dark .application:not(.theme-light), .application.theme-dark):has(${s}) input[type="checkbox"]:not(:checked, :indeterminate):disabled::after { border-color: #808080; }
/* Footer switch (footerSwitch): a labelled checkbox beside the submit button. */
.${p}-footer-row { display: flex; align-items: center; gap: 0.4rem; }
.${p}-footer-row > button[type="submit"] { flex: 1; }
.${p}-footer-switch { display: inline-flex; align-items: center; gap: 0.3rem; flex: 0 0 auto; white-space: nowrap; margin: 0 0.5rem 0 0; cursor: pointer; }
.${p}-footer-switch input { margin: 0; }
.${p}-footer-switch[hidden] { display: none; }

/* Weighted slider (ui.range with curve / zeroAt / end, and kit.weighted on a Foundry row). */
.${p}-wslide, .${p}-weighted-fields { display: flex; align-items: center; gap: 0.4rem; min-width: 0; }
/* (Parent + element in the selectors: Foundry's own .form-fields input rules would otherwise stretch the box.) */
:is(.${p}-wslide, .${p}-weighted-fields) > input.${p}-wslider { flex: 1; min-width: 0; margin: 0; height: var(--${p}-ctl-h); }
:is(.${p}-wslide, .${p}-weighted-fields) > input.${p}-wbox { flex: 0 0 var(--${p}-num-w); width: var(--${p}-num-w); min-width: 0; height: var(--${p}-ctl-h); padding-block: 0; text-align: right; }
:is(.${p}-wslide, .${p}-weighted-fields) > input.${p}-wbox.${p}-wbox-wide { flex-basis: calc(var(--${p}-num-w) + 1.3em); width: calc(var(--${p}-num-w) + 1.3em); }
/* The dial and its margin stand two rows high, with the label and box at the top. */
.${p}-row:has(> .${p}-turn) { align-items: start; }
.${p}-turn { display: flex; align-items: flex-start; justify-content: flex-end; gap: 0.4rem; min-width: 0; }
.${p}-turn > .${p}-turn-num { flex: 0 0 var(--${p}-num-w); width: var(--${p}-num-w); height: var(--${p}-ctl-h); padding-block: 0; text-align: right; }
.${p}-turn > .${p}-unit { line-height: var(--${p}-ctl-h); }
.${p}-dial { position: relative; flex: 0 0 auto; margin-block: 2px; width: var(--${p}-dial-size); aspect-ratio: 1; box-sizing: border-box; border-radius: 50%; cursor: grab; touch-action: none; user-select: none;
  background: rgb(0 0 0 / 0.12); box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 60%, transparent); }
.${p}-dial:hover { box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 85%, transparent); }
.${p}-dial:active { cursor: grabbing; }
/* A tick at each quarter turn. */
.${p}-dial::before { content: ""; position: absolute; inset: 3px; opacity: 0.6;
  background: linear-gradient(currentColor, currentColor) top / 1px 4px, linear-gradient(currentColor, currentColor) bottom / 1px 4px, linear-gradient(currentColor, currentColor) left / 4px 1px, linear-gradient(currentColor, currentColor) right / 4px 1px; background-repeat: no-repeat; }
.${p}-dial::after { content: ""; position: absolute; inset: 0; margin: auto; width: 6px; height: 6px; border-radius: 50%; background: var(--color-warm-2, #ee9b3a); }
.${p}-arm { position: absolute; left: calc(50% - 1px); bottom: 50%; width: 2px; height: calc(50% - 4px); border-radius: 1px; background: color-mix(in srgb, var(--color-warm-2, #ee9b3a) 75%, currentColor); transform-origin: 50% 100%; transform: rotate(var(--${p}-arm, 0deg)); }
/* A number box drags sideways until it is typed in. */
:is(input[data-${p}-step], input.${p}-wbox):not(:focus, :disabled, :read-only) { cursor: ew-resize; touch-action: pan-y; }
/* Foundry's row sets a gap of its own, which would put the unit out of its box. */
.${p}-weighted-fields.${p}-weighted-fields { gap: var(--${p}-unit-gap) !important; }
/* A default reads at 4.5:1 or better on either theme, quieter than a value of its own. */
:is(${s}, .${p}-weighted-fields) input::placeholder { color: color-mix(in srgb, var(--input-text-color, currentColor) 75%, transparent); opacity: 1; }
/* The unit lies over its box's right end, taking no room of its own (margin: its width and the row's gap), and lets clicks through. */
:is(.${p}-slide, .${p}-field, .${p}-turn, .${p}-wslide, .${p}-weighted-fields) { --${p}-unit-gap: 0.4rem; gap: var(--${p}-unit-gap); }
:is(.${p}-slide, .${p}-field, .${p}-turn, .${p}-wslide, .${p}-weighted-fields) > .${p}-unit { position: relative; z-index: 1; flex: 0 0 5rem; width: 5rem; margin-left: calc(-5rem - var(--${p}-unit-gap)); padding-right: 0.45rem; box-sizing: border-box; text-align: right; pointer-events: none; white-space: nowrap; font-variant-numeric: tabular-nums; font-size: 0.9em; color: var(--color-form-label, inherit); opacity: 0.72; }
:is(.${p}-slide, .${p}-field, .${p}-turn, .${p}-wslide, .${p}-weighted-fields) > input:is([type="number"], .${p}-wbox) { padding-right: calc(0.45rem + var(--${p}-unit-ch, 0) * 0.45em); }
:is(input[data-${p}-word-default]:placeholder-shown, .${p}-wbox-word) ~ .${p}-unit { visibility: hidden; }
.${p}-wvalue[hidden], .${p}-weighted-fields > input[hidden] { display: none !important; }

.${p}-field-menu { position: fixed; z-index: 10000; min-width: 15rem; max-width: 24rem; padding: 0.25rem 0;
  background: var(--${p}-surface); color: var(--color-text-light-highlight, #f0f0e0);
  border: 1px solid var(--color-cool-3, #555); border-radius: 6px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5); font-size: var(--font-size-13, 13px); }
.${p}-field-menu .${p}-menu-info { padding: 0.2rem 0.7rem 0.3rem; opacity: 0.6; font-style: italic; border-bottom: 1px solid rgba(255, 255, 255, 0.1); margin-bottom: 0.15rem; }
.${p}-field-menu button { display: flex; align-items: center; gap: 0.5rem; width: 100%; height: auto; margin: 0; padding: 0.3rem 0.7rem;
  background: none; border: none; border-radius: 0; color: inherit; text-align: left; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.${p}-field-menu button i { width: 1rem; text-align: center; opacity: 0.8; flex: 0 0 1rem; }
.${p}-field-menu button:hover:not([disabled]) { background: rgba(255, 255, 255, 0.1); }
.${p}-field-menu button[disabled] { opacity: 0.35; cursor: default; }
${previewCss(p)}`;
}
