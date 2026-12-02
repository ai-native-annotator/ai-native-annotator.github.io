// @ts-check

import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const js = join(root, 'js');

/** A folder may import from itself and from the folders before it; app.js from all of them. */
const LAYERS = ['infra', 'i18n', 'services', 'state', 'components', 'modes'];

const NAMED_IMPORT = /import\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"]/g;
const ANY_IMPORT = /(?:^|[^\w$.])(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
const DECLARED = /^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm;
const LISTED = /^export\s*\{([^}]*)\}(?:\s*from\s*['"](\.[^'"]+)['"])?/gm;
const STAR = /^export\s*\*\s*from\s*['"](\.[^'"]+)['"]/gm;

test('every name a module imports is exported by the module it names', async () => {
  // The browser checks this only when it links the page: one wrong name and nothing runs, with one
  // line in the console (it is what infra/boot-check.js recovers from when the cause is a stale file).
  const sources = await modules();
  /** @type {Map<string, Set<string>>} */
  const cache = new Map();

  /** @param {string} file @returns {Set<string>} */
  function exportsOf(file) {
    const known = cache.get(file);
    if (known) return known;
    const names = new Set();
    cache.set(file, names);
    const source = sources.get(file) ?? '';
    for (const match of source.matchAll(DECLARED)) names.add(match[1]);
    for (const match of source.matchAll(LISTED)) {
      for (const part of match[1].split(',')) {
        const name = part
          .trim()
          .split(/\s+as\s+/)
          .pop();
        if (name) names.add(name);
      }
    }
    for (const match of source.matchAll(STAR)) {
      for (const name of exportsOf(resolve(dirname(file), match[1]))) names.add(name);
    }
    return names;
  }

  const wrong = [];
  for (const [file, source] of sources) {
    for (const match of source.matchAll(NAMED_IMPORT)) {
      const target = resolve(dirname(file), match[2]);
      const offered = exportsOf(target);
      for (const part of match[1].split(',')) {
        const name = part.trim().split(/\s+as\s+/)[0];
        if (name && !offered.has(name)) wrong.push(`${shown(file)}: ${name} from ${shown(target)}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
});

test('the folders of js/ are layers: a module imports only from its own layer or one below', async () => {
  // infra < i18n < services < state < components < modes < app.js; and one mode never imports
  // another (what two modes share is a component)
  const sources = await modules();
  const wrong = [];
  for (const [file, source] of sources) {
    const from = shown(file).split('/');
    for (const match of source.matchAll(ANY_IMPORT)) {
      const to = shown(resolve(dirname(file), match[1])).split('/');
      if (to.length === 1)
        wrong.push(`${from.join('/')} imports ${to.join('/')} (the entry point)`);
      else if (from.length > 1 && LAYERS.indexOf(to[0]) > LAYERS.indexOf(from[0])) {
        wrong.push(`${from.join('/')} imports ${to.join('/')} (a layer above it)`);
      } else if (from[0] === 'modes' && to[0] === 'modes' && from[1] !== to[1]) {
        wrong.push(`${from.join('/')} imports ${to.join('/')} (another mode)`);
      }
    }
  }
  assert.deepEqual(wrong, []);

  const folders = (await readdir(js, { withFileTypes: true })).filter((entry) =>
    entry.isDirectory(),
  );
  assert.deepEqual(
    folders.map((entry) => entry.name).sort(),
    [...LAYERS].sort(),
    'a folder of js/ that is not a layer',
  );
});

/** @returns {Promise<Map<string, string>>} every module under js/, by its path */
async function modules(directory = js) {
  const found = new Map();
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory())
      for (const [file, source] of await modules(path)) found.set(file, source);
    else if (entry.name.endsWith('.js')) found.set(path, await readFile(path, 'utf8'));
  }
  return found;
}

/** @param {string} file */
function shown(file) {
  return relative(js, file).split(sep).join('/');
}
