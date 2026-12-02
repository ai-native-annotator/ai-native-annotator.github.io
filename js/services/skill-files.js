/**
 * Edited skill files, kept in this browser.
 *
 * Every save of a file is a version {at, content, note, source}; the last version is the one
 * the skills run with. The originals stay on the server (data/skillparse/), so "back to the
 * original" is a fetch, never a lost edit. One kept value per skillset (infra/db.js):
 *
 *   "files:<skillset>" = {"<path under /sp>": [version, ...]}
 */

import { keptValue, keepValue } from '../infra/db.js';

/** Every edited file of a skillset: {path: [version, ...]}. */
const read = (sid) => keptValue(`files:${sid}`) || {};

/** When storage is blocked, the edit still applies to this visit. */
const write = (sid, data) => { keepValue(`files:${sid}`, data); };

export { read as edited };

export function versions(sid, path) {
  return read(sid)[path] || [];
}

export function addVersion(sid, path, content, note = '', source = 'manual') {
  const data = read(sid);
  data[path] = [...(data[path] || []), { at: new Date().toISOString(), content, note, source }];
  return write(sid, data);
}

export function forget(sid, path) {
  const data = read(sid);
  delete data[path];
  return write(sid, data);
}

const ROOT = new URL('../../data/skillparse/', import.meta.url);
let manifest = null;

async function fetchOk(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

/** A file as the site ships it; MANIFEST.json says which file holds a path of the Python file system. */
export async function original(path) {
  manifest ||= fetchOk(new URL('MANIFEST.json', ROOT)).then((res) => res.json());
  const src = (await manifest).files[path];
  if (!src) throw new Error(`${path}: not a file of the site`);
  return (await fetchOk(new URL(src, ROOT))).text();
}

/** Every edited file of a skillset as one JSON object {path: content}, for download. */
export function bundle(sid) {
  const out = {};
  for (const [path, vs] of Object.entries(read(sid))) {
    if (vs.length) out[path] = vs[vs.length - 1].content;
  }
  return out;
}
