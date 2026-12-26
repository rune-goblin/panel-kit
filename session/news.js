/** @import { Change } from "./session" */
/** @typedef {(changes: readonly Change[]) => void} Listener */

/** @param {string} name @param {string} wanted an exact name, or a prefix ending in "." */
const matches = (name, wanted) => (wanted.endsWith(".") ? name.startsWith(wanted) : name === wanted);

/** What a session tells its subscribers. The changes of one moment arrive together. */
export class News {
  /** @type {Set<{ listener: Listener, names?: readonly string[] }>} */ #subscribers = new Set();
  /** @type {Change[]} */ #waiting = [];
  #report;

  /** @param {(message: string, error: unknown) => void} report */
  constructor(report) { this.#report = report; }

  /** @param {Listener} listener @param {readonly string[]} [names] */
  subscribe(listener, names) {
    const subscriber = { listener, names };
    this.#subscribers.add(subscriber);
    return () => { this.#subscribers.delete(subscriber); };
  }

  /** @param {Change} change */
  tell(change) {
    if (!this.#waiting.length) queueMicrotask(() => this.deliver());
    this.#waiting.push(change);
  }

  deliver() {
    const news = this.#waiting;
    this.#waiting = [];
    if (!news.length) return;
    for (const { listener, names } of [...this.#subscribers]) {
      const heard = names ? news.filter(({ name }) => names.some(wanted => matches(name, wanted))) : news;
      if (!heard.length) continue;
      try { listener(heard); }
      catch (error) { this.#report("a subscriber of the window's edits failed", error); }
    }
  }
}
