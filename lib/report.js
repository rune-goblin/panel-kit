/** A module's failures this session, each logged as "id | message". */
export function createReport(id) {
  const reported = new Map();

  function record(key, message, err) {
    const known = reported.get(key);
    if (known) { known.count++; return false; }
    reported.set(key, { key, message, error: String(err?.stack ?? err), at: new Date().toISOString(), count: 1 });
    return true;
  }
  const log = (message, err) => console.error(`${id} | ${message}`, err);

  return {
    /** For paths that run per wall or per frame: logs the first failure of a key and counts the rest. */
    errorOnce(key, message, err) { if (record(key, message, err)) log(message, err); },
    /** Logs every time. */
    reportError(message, err) { record(message, message, err); log(message, err); },
    /** The first failure of each key, with its count. */
    failures: () => [...reported.values()].map(failure => ({ ...failure }))
  };
}
