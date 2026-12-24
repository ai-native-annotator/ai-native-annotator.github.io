/**
 * What is kept in this browser's IndexedDB, which holds far more than localStorage:
 *
 *   work     "<skillset>|<doc>" -> {at, skillset, doc, wave, item, steps, confirmed, state}
 *            state is the bridge's snapshot(): every step of every wave, as it stands
 *   imports  "<doc>" -> {name, text, fmt, at}: the documents imported here, imported again into
 *            the page's Python at start (its file system lives only as long as the page)
 *   kept     "<name>" -> a value the page reads all the time, so it is also held in memory:
 *            "files:<skillset>" every version of the skill files edited here (services/skill-files.js),
 *            "moderation:<doc>" the annotations being moderated and what was decided (modes/moderate)
 *
 * Nothing here is sent anywhere. Storage can be blocked (a private window, cleared site data):
 * then every call quietly does nothing and the page works as before, without keeping anything.
 */

import { KEYS, OLD_KEYS, readJson, writeJson } from './local.js';

// `kept` has a database of its own: adding a store to `skillparse` would need a new version of
// it, which waits for as long as another tab still has the old one open
const DATABASES = { skillparse: ['work', 'imports'], 'skillparse-kept': ['kept'] };
const opened = new Map();

function db(name) {
  if (!opened.has(name)) {
    opened.set(name, new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => DATABASES[name].forEach((s) => {
        if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
      });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch(() => null));
  }
  return opened.get(name);
}

async function run(store, mode, fn) {
  try {
    const d = await db(Object.keys(DATABASES).find((name) => DATABASES[name].includes(store)));
    if (!d) return undefined;
    return await new Promise((resolve, reject) => {
      const tx = d.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('skillparse: browser storage', err);
    return undefined;
  }
}

export const workKey = (skillset, doc) => `${skillset}|${doc}`;
export const getWork = (key) => run('work', 'readonly', (s) => s.get(key));
export const putWork = (key, rec) => run('work', 'readwrite', (s) => s.put(rec, key));
export const dropWork = (key) => run('work', 'readwrite', (s) => s.delete(key));

export async function allImports() {
  const recs = await run('imports', 'readonly', (s) => s.getAll());
  return (recs || []).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}
export const dropImport = (name) => run('imports', 'readwrite', (s) => s.delete(name));
export const putImport = (rec) => run('imports', 'readwrite', (s) => s.put({ ...rec, at: new Date().toISOString() }, rec.name));

/** The document last open, for the next visit. */
export function lastOpen(value) {
  if (value === undefined) return readJson(KEYS.last, null);
  writeJson(KEYS.last, value);
  return null;
}

// ------------------------------------------------------------------ kept values

const kept = new Map();           // name -> value, as it is in the `kept` store
// another tab of the page that keeps a value says so, and this tab has it too
const tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('skillparse-kept') : null;
tabs?.addEventListener('message', ({ data }) => {
  if (data.value === null) kept.delete(data.name);
  else kept.set(data.name, data.value);
});

/**
 * Read every kept value into memory, once, before the page draws anything from them (app.js).
 * What earlier versions of the page kept in localStorage is moved over, and taken out of
 * localStorage once it is safely here.
 */
export async function loadKept() {
  const [names, values] = await Promise.all([
    run('kept', 'readonly', (s) => s.getAllKeys()), run('kept', 'readonly', (s) => s.getAll())]);
  (names || []).forEach((name, k) => kept.set(name, values[k]));
  const stored = names !== undefined;           // false: no IndexedDB here, the old copies stay where they are
  const moved = [];
  const move = (name, value, oldKey) => {
    if (!kept.has(name)) {
      kept.set(name, value);
      moved.push(run('kept', 'readwrite', (s) => s.put(value, name)));
    }
    return oldKey;
  };
  const old = [];
  try {
    for (let k = 0; k < localStorage.length; k++) {
      const key = localStorage.key(k);
      if (key.startsWith(OLD_KEYS.files)) old.push(move(`files:${key.slice(OLD_KEYS.files.length)}`, readJson(key), key));
    }
    const sessions = readJson(OLD_KEYS.moderation, null);
    if (sessions) {
      for (const [doc, s] of Object.entries(sessions)) move(`moderation:${doc}`, s);
      old.push(OLD_KEYS.moderation);
    }
    await Promise.all(moved);
    if (stored) old.forEach((key) => localStorage.removeItem(key));
  } catch { /* storage blocked: nothing to move */ }
}

/** A kept value (the object itself: change it, then keepValue it), or the fallback. */
export function keptValue(name, fallback = null) {
  return kept.has(name) ? kept.get(name) : fallback;
}

/** Keep a value under a name (null or undefined: forget it). Returns once it is stored. */
export function keepValue(name, value) {
  const gone = value === null || value === undefined;
  if (gone) kept.delete(name);
  else kept.set(name, value);
  try { tabs?.postMessage({ name, value: gone ? null : value }); } catch { /* a value that cannot be copied stays in this tab */ }
  return run('kept', 'readwrite', (s) => (gone ? s.delete(name) : s.put(value, name)));
}
