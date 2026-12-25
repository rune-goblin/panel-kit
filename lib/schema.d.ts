export type Kind = "number" | "boolean" | "string" | "choice" | "colour" | "file" | "list" | "object";

/** What the store takes. A module's `core/` reads these on hot paths, so they are plain data. */
export interface Stored<V = unknown> {
  kind: Kind;
  /** null: the setting has no value of its own and follows something else (a world setting, a door type). */
  default: V | null;
  min?: number;
  max?: number;
  choices?: readonly V[];
  /** A stored 0 that means "none" (Slow Doors' `accepts: "orZero"`). */
  zeroIsNone?: boolean;
}

/** What a shown fact is worked out from. The module supplies `facts`; the kit never reads Foundry here. */
export interface Context<Facts = Record<string, unknown>> {
  /** A field's own value: null while blank. */
  get(name: string): unknown;
  /** A field's value, or its default while blank. */
  inForce(name: string): unknown;
  facts: Facts;
}

export type Dynamic<T, F = Record<string, unknown>> = T | ((ctx: Context<F>) => T);

export type Control = "slider" | "number" | "pair" | "choice" | "tick" | "colour" | "file" | "text" | "hidden";

export interface Curve {
  /** The value at half travel. */
  mid: number;
  symmetric?: boolean;
  /** For a range below 0: the share of travel where 0 sits. */
  zeroAt?: number;
}

/** One end of a slider that means "none" (a wall top of infinity). */
export interface End {
  at: "min" | "max";
  value: number | null;
  label: string;
}

/** Why a row is out of use. Each reason is kept apart, so two rules can act on one row. */
export interface RowState {
  dim?: string | false;
  hide?: string | false;
  lock?: string | false;
}

/** What the user is offered. It may be narrower than `Stored`: a mural's rotation is stored to ±360 and offered to ±180. */
export interface Shown<F = Record<string, unknown>> {
  control: Control;
  min?: Dynamic<number, F>;
  max?: Dynamic<number, F>;
  step?: number;
  unit?: Dynamic<string, F>;
  curve?: Curve;
  end?: End;
  snap?: "near0" | number | ((value: number) => number);
  /** Stored 0–1, shown 0–100. */
  scale?: number;
  /** A typed value may pass the slider's ends. */
  free?: boolean;
  choices?: Dynamic<readonly unknown[], F>;
  /** What a blank field stands for and shows greyed. It wins over `Stored.default`. */
  default?: Dynamic<unknown, F>;
  /** Where a blank slider rests when its default is no number ("Auto"). */
  rest?: number;
  /** The second key of a pair, and whether the two can be linked. */
  pair?: { key: string; link?: boolean };
  state?: (ctx: Context<F>) => RowState;
}

export interface Setting<V = unknown, F = Record<string, unknown>> {
  key: string;
  stored: Stored<V>;
  /** Absent: the setting has no row (a mural's `glow`). The session still carries its value. */
  shown?: Shown<F>;
  /**
   * "edit" (the default): close without Update restores it.
   * "action": it stands on close, and its result becomes the opening value (Loop, a preset).
   */
  commit?: "edit" | "action";
  /** The id of the store that reads and writes it, from the same `Contribution.stores`. Absent: the document, at `name(key)`. */
  store?: string;
  /**
   * Field names that a change of this setting makes some client write (a mural's Fit "Wall height from image"
   * makes the active GM's client save the wall's top). The session takes each one's opening value when this
   * setting is first edited and restores it with the setting.
   */
  follows?: readonly string[];
}

export interface Schema<F = Record<string, unknown>> {
  module: string;
  /** The form field's name for a key: `flags.wall-murals.mural.<key>`. Field names keep their current shape. */
  name(key: string): string;
  /** The label is `text(key)`, the hint `text(key + "Hint")`, a choice's word `text(key + "_" + choice)`. */
  text(key: string): string;
  settings: readonly Setting<unknown, F>[];
}
