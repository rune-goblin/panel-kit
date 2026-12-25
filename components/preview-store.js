const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };

/** What the preview window remembers on this client. Storage can be full or blocked: then it remembers nothing. */
export const store = {
  get(key, dflt = {}) { const saved = read(key); return { ...dflt, ...(typeof saved === "object" ? saved : null) }; },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not remembered */ } },
  drop(key) { try { localStorage.removeItem(key); } catch { /* nothing to forget */ } }
};
