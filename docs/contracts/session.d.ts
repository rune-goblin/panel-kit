/** "input": a drag or typing in progress, shown on this screen only. "change": committed, and saved. */
export type Phase = "input" | "change";

/**
 * "user": this window. "map": the object changed on the canvas. "remote": another user, another window or a module
 * saved it. "action": an action of this window wrote it. "restore": close put it back. "rejected": Foundry refused
 * a save, and the field took the document's value again.
 */
export type Origin = "user" | "map" | "remote" | "action" | "restore" | "rejected";

export interface Change {
  name: string;
  value: unknown;
  previous: unknown;
  phase: Phase;
  origin: Origin;
}

/** A place other than the document's own data path (wall heights go through Wall Profile; a wall's `c` is one array). */
export interface Store {
  read(document: unknown, name: string): unknown;
  /** Its share of the window's one batched `document.update`. */
  toUpdate(changes: Readonly<Record<string, unknown>>, document: unknown): Record<string, unknown>;
}

/** Every write of a session carries its id in the update's options under this key. */
export declare const SESSION_OPTION: "panelSession";

/**
 * One per open wall or light window, made by the host. The README's "Session lifecycle" gives each rule its test.
 *
 * Values
 * - Every named field in the form belongs to it, whoever drew the field.
 * - The values are the real document's. It keeps no second copy of a saved value.
 * - It learns field names, stores, actions and followers from the schemas that sections bring (`Contribution.schema`).
 *   A field in no schema is read and written at its own name on the document.
 *
 * Preview and commit
 * - "input" updates the document's source on this client, marks the field previewed and tells subscribers.
 *   Nothing is sent.
 * - "change" is saved, batched with every other change of that moment into one `document.update` without a redraw.
 * - A previewed field is saved on "change" even when the value equals the preview, with Foundry's `diff` off:
 *   the local source already holds the value, and a diffed update would send nothing.
 * - Writes leave one at a time, in order. Each carries `SESSION_OPTION` with this session's `id`.
 *
 * Outside changes
 * - An update without this session's id is an outside change, another GM's session included. Its value joins the
 *   opening values and shows in its field, unless the user is typing or dragging there. That field keeps the user's
 *   value, which is saved when it rests.
 * - A field named in an edited setting's `follows` is this window's own, whichever client wrote it.
 *
 * Close
 * - Update keeps. Close without a successful submit restores each edited field, and each field that follows one, to
 *   its opening value, and only while the document still holds the value this window wrote: a later outside edit stands.
 * - Close waits for a write in flight, then restores in one write.
 * - A closing window takes no further change.
 *
 * Failure
 * - A save that Foundry rejects: the fields of that write take the document's values again, subscribers hear
 *   "rejected", and the user is told once.
 * - A restore that fails: the user is told, and `closed` still resolves "restored".
 *
 * Only plain data and callbacks cross it, so a module on another copy of the kit can use it.
 */
export interface Session {
  readonly id: string;
  readonly document: unknown;
  readonly state: "open" | "closing" | "closed";
  /**
   * False for a user who is no GM, for a window kind that a module stood down (`Hosts.standDown`), and for a light
   * window whose sheet is not the kit's. The session then reports values and "input" changes as usual, sends
   * nothing and restores nothing: the window saves as it did before the kit.
   */
  readonly live: boolean;

  get(name: string): unknown;
  opening(name: string): unknown;
  edited(name?: string): boolean;

  /**
   * As if the user had typed it: the field shows it, and subscribers hear it. A value equal to the present one does
   * nothing, except a "change" on a previewed field, which saves it.
   */
  set(name: string, value: unknown, phase?: Phase): void;
  setMany(values: Readonly<Record<string, unknown>>, phase?: Phase): void;

  /** `names`: exact names, or a prefix ending in "." (`flags.penumbra.gobo.`). Changes of one moment arrive together. */
  subscribe(listener: (changes: readonly Change[]) => void, names?: readonly string[]): () => void;

  /**
   * Saves what is pending and runs the action. The fields of this document that the action's writes changed take
   * their new values as opening values, and so do `names` (a flag with no field). Every other field keeps its
   * opening value, so an earlier edit still restores on close.
   */
  act(action: () => unknown | Promise<unknown>, names?: readonly string[]): Promise<void>;
  /** The named fields' present values become their opening values. */
  rebase(names: readonly string[]): void;
  flush(): Promise<void>;

  /**
   * Held: the document goes back to its opening values, for every client, and edits wait in their fields, marked.
   * Released: the fields' values are written again. Penumbra's Preview switch.
   */
  hold(on: boolean): void;
  readonly held: boolean;

  /** For the window's adapter (a wall's `c`). A module's stores come with its `Contribution`. An id used twice throws. */
  registerStore(id: string, store: Store): void;

  /**
   * What Update sends, from the expanded object that Foundry prepared for the update. The adapter calls it.
   * - Only fields edited in this window pass. An untouched field would send what it shows, and a tick that shows
   *   an inherited default would write it (Slow Doors' Enabled).
   * - A field whose setting names a store goes through the store, and its form name stays out (`sd-height-wallTop`).
   * - A field of a section that another stands in for stays out.
   * With `live` false it returns `formData` unchanged.
   */
  submitData(formData: Readonly<Record<string, unknown>>): Record<string, unknown>;

  /** A second set of named fields showing the same values (the preview window's panel). */
  attach(root: HTMLElement): () => void;

  /**
   * Resolves when the window has closed: "kept" after a submit that succeeded, "restored" otherwise. A click on
   * Update whose form fails validation is no submit.
   */
  readonly closed: Promise<"kept" | "restored">;
}
