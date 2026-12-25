import type { Schema } from "../lib/schema";
import type { Session, Store } from "../session/session";

export type WindowKind = "wall" | "light";

/**
 * Places, top to bottom. The adapter fixes each to Foundry's own rows by field name.
 * wall: "head" is the pinned block; "heights" follows the fieldset holding `door`; "door" follows Door Animation;
 * "end" follows the last of the wall's own blocks.
 * light: "head" sits above the tabs; "placement" follows `elevation`; "appearance" and "end" close the Basic tab.
 */
export type Place = {
  wall: "head" | "heights" | "door" | "end" | "footer";
  light: "head" | "placement" | "appearance" | "end" | "footer";
};

export interface SectionRef {
  module: string;
  id: string;
}

export type Release = () => void;

/**
 * A named field of the window, Foundry's or a module's. The host applies each lock, hide and dim again after every
 * redraw, and a control that another reason already disabled stays disabled on release.
 */
export interface FieldHandle {
  readonly name: string;
  /** The present element and its row. They change at a redraw, so never keep them. */
  readonly element: HTMLElement | null;
  readonly row: HTMLElement | null;
  lock(reason: string, note?: string): Release;
  hide(reason: string): Release;
  dim(reason: string): Release;
}

export interface SectionHandle {
  readonly ref: SectionRef;
  readonly present: boolean;
  hide(reason: string): Release;
  dim(reason: string, note?: string): Release;
}

export interface WindowHost<K extends WindowKind = WindowKind> {
  readonly kind: K;
  readonly app: unknown;
  readonly document: unknown;
  readonly session: Session;
  /** Aborted when the window closes. */
  readonly signal: AbortSignal;

  field(name: string): FieldHandle;
  /** For a neighbour on a release from before the host, the adapter finds its section by that release's markup. */
  section(ref: SectionRef): SectionHandle;

  /** A labelled tick beside Update (Loop). The same switch per key through every redraw. */
  footerSwitch(options: { key: string; label: string; hint?: string; checked: boolean; onChange(checked: boolean): void }): Release;

  /** After each redraw by Foundry, once every section is back in place. */
  onRedraw(listener: () => void): Release;
  /** The window takes its content's height again. */
  fit(): void;
}

export interface Mounted {
  destroy(): void;
}

/**
 * A module's section in a kind of window, declared once at init.
 * - The host owns `target`, keeps it through redraws, and moves it as one piece.
 * - Lifting `target` out of the page drops focus. The host records the focused field, its selection and its
 *   unfinished text before a redraw and puts them back after it, for a section moved and for one mounted again.
 * - The host may destroy and mount a section again at any moment, so a section draws itself from the session alone.
 * - Order inside a place is by `order`, then by module id, whichever module loaded first.
 * - A field name belongs to one schema. A contribution whose schema names a field that another already holds is
 *   refused with an error in the console, unless it stands in for that section.
 */
export interface Contribution<K extends WindowKind = WindowKind> {
  ref: SectionRef;
  window: K;
  place: Place[K];
  order?: number;
  /** Asked at each open and each redraw: a GM, a door, heights switched on. */
  when?(host: WindowHost<K>): boolean;
  mount(target: HTMLElement, host: WindowHost<K>): Mounted;
  /** Whether the section folds from its titles. True when left out: the host adds the arrows and remembers what is folded. */
  folds?: boolean;
  /** Sections this one replaces while it is shown. Their fields are hidden and take no part in saving. */
  standsInFor?: readonly SectionRef[];
  /** The section's settings. The session binds each field name to its store, its `commit` and its `follows`. */
  schema?: Schema;
  /** The stores that `schema` names, by id. The host registers each as `<module>.<id>`. */
  stores?: Readonly<Record<string, Store>>;
}

export interface Hosts {
  readonly minor: number;
  contribute(contribution: Contribution): void;
  /** The host of an open window, or null for a window the kit does not manage. */
  of(app: unknown): WindowHost | null;
  /**
   * Windows of this kind opened from now on get a session that is not live. A module calls it at `ready` when an
   * active neighbour is on a release that saves the window's fields itself and cannot be told to stop.
   */
  standDown(window: WindowKind, reason: string): void;
  readonly [SHEET_KEY]: SheetMethods;
}

/** `Symbol.for("rune-goblin.panel-sheet.1")`: the chosen host's answers to a live light sheet. */
export declare const SHEET_KEY: unique symbol;

/** `Symbol.for("rune-goblin.panel-live-sheet.1")`: a static `true` on a light sheet class that hands its saving to the host. */
export declare const LIVE_SHEET: unique symbol;

/** Foundry's own method, bound to the sheet. */
type Next<A extends unknown[], R> = (...args: A) => R;

/**
 * The methods of Foundry's light sheet that a live sheet hands to the host. The sheet's class comes from the copy of
 * the kit in the module that registers it, and the host may come from a newer copy, so these stay as they are for the
 * life of contract 1. `next` is Foundry's own method, and the host decides whether and with what to call it.
 */
export interface SheetMethods {
  createPreview(app: any, next: Next<[data?: object], Promise<any>>, data?: object): Promise<any>;
  previewChanges(app: any, next: Next<[changes: object], void>, changes: object): void;
  destroyPreview(app: any, next: Next<[], void>): void;
  processSubmitData(
    app: any,
    next: Next<[event: Event, form: HTMLFormElement, data: Record<string, unknown>, options?: object], Promise<any>>,
    event: Event, form: HTMLFormElement, data: Record<string, unknown>, options?: object
  ): Promise<any>;
  preClose(app: any, next: Next<[options?: object], Promise<void>>, options?: { submitted?: boolean }): Promise<void>;
}

/**
 * How copies of the kit share one host. Each copy pushes a candidate as its module loads. The first call to `hosts()`
 * builds the candidate with the highest minor, then the highest patch, and every copy uses that one from then on.
 * A minor only adds to these contracts. A change that removes or alters anything takes a new `contract` number and a
 * new symbol. One host manages a window, so a later contract's host must carry contract 1's contributions itself.
 */
export interface HostCandidate {
  contract: 1;
  minor: number;
  patch: number;
  create(): Hosts;
}

export interface HostRegistry {
  candidates: HostCandidate[];
  /** Contributions made before the host was built. */
  waiting: Contribution[];
  chosen?: Hosts;
}

/** `globalThis[Symbol.for(HOST_KEY)]` holds the `HostRegistry`. */
export declare const HOST_KEY: "rune-goblin.panel-host.1";
