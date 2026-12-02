// @ts-check

import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('the page says everything in both languages: zh and en have the same keys', async () => {
  // a key in one language only shows up as English in the Chinese page (or as the bare key)
  const i18n = await import(pathToFileURL(join(root, 'js', 'i18n', 'index.js')).href);
  for (const file of await stringModules(join(root, 'js'))) await import(pathToFileURL(file).href);
  const { zh, en } = i18n.dictionaries();
  assert.deepEqual(keys(zh), keys(en));
  assert.ok(keys(zh).length > 300, 'the views’ strings were not loaded');
});

/** @param {Record<string, unknown>} dictionary @returns {string[]} every key, a nested one as a.b */
function keys(dictionary, prefix = '') {
  return Object.entries(dictionary)
    .flatMap(([key, value]) =>
      value && typeof value === 'object'
        ? keys(/** @type {Record<string, unknown>} */ (value), `${prefix}${key}.`)
        : [`${prefix}${key}`],
    )
    .sort();
}

/** @param {string} directory @returns {Promise<string[]>} the modules that only add strings */
async function stringModules(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...(await stringModules(path)));
    else if (/(^|-)strings\.js$/.test(entry.name)) found.push(path);
  }
  return found;
}
