#!/usr/bin/env node
// @ts-check

/**
 * Write index.html's list of modules: one <link rel="modulepreload"> for every module the page
 * is made of.
 *
 *   node scripts/build-preload.mjs
 *
 * Run after adding, moving or deleting a module under js/ (test/repository-integrity.test.mjs
 * fails when the list is not what this writes). Without the list the browser finds the modules one
 * import at a time: it fetches app.js, reads what that imports, fetches those, and so on, one
 * round trip to the host per level. With it they are all asked for at once.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = 'js/app.js';
const START = '<!-- modules: written by scripts/build-preload.mjs -->';
const END = '<!-- /modules -->';
const IMPORT = /(?:^|[^\w$.])(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;

/** Every module reachable from the entry by static imports, the entry first, in the order found. */
export async function moduleGraph() {
  const found = [ENTRY];
  for (let k = 0; k < found.length; k++) {
    const file = join(root, found[k]);
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(IMPORT)) {
      const path = relative(root, resolve(dirname(file), match[1]))
        .split(sep)
        .join('/');
      if (!found.includes(path)) found.push(path);
    }
  }
  return found;
}

/** The lines between the two marks of index.html, as the page should have them. */
export async function preloadLines() {
  return (await moduleGraph()).map((path) => `<link rel="modulepreload" href="${path}">`);
}

/** @param {string} html @returns {string[] | null} the lines index.html has now */
export function preloadLinesIn(html) {
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start < 0 || end < start) return null;
  return html
    .slice(start + START.length, end)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = join(root, 'index.html');
  const html = await readFile(file, 'utf8');
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start < 0 || end < start) throw new Error(`index.html has no ${START} … ${END}`);
  const lines = await preloadLines();
  await writeFile(
    file,
    `${html.slice(0, start + START.length)}\n${lines.join('\n')}\n${html.slice(end)}`,
  );
  console.log(`wrote ${lines.length} modules to index.html`);
}
