// @ts-check

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test("the page's Python passes its own tests (test/python, no browser and no model)", () => {
  // needs PyYAML and numpy, which the browser gets from Pyodide: pip install pyyaml numpy
  const run = spawnSync('python3', ['-m', 'unittest', 'discover', '-s', join('test', 'python')], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
});

test('the page calls only the Python methods sp_bridge lists, and every listed one is called', async () => {
  // py('name', …) in the page, against METHODS in data/skillparse/bridge/sp_bridge.py: a method
  // renamed on one side only would otherwise be found when someone clicks the button
  const called = new Map();
  for (const file of await modules(join(root, 'js'))) {
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/\bpy\(\s*'([A-Za-z_]+)'/g)) {
      called.set(match[1], file.slice(root.length + 1));
    }
    // a method name the page does not write out could not be checked here
    const unnamed = [...source.matchAll(/\bpy\(\s*(?!')([^)\s,]+)/g)]
      .map((match) => match[1])
      .filter((argument) => argument !== 'method' || !file.endsWith('py.js'));
    assert.deepEqual(
      unnamed,
      [],
      `${file.slice(root.length + 1)}: py() is called without a literal method name`,
    );
  }

  const listed = spawnSync(
    'python3',
    ['-c', 'import json, local_bridge; print(json.dumps(sorted(local_bridge.bridge().METHODS)))'],
    { cwd: join(root, 'scripts'), encoding: 'utf8' },
  );
  assert.equal(listed.status, 0, listed.stderr);
  const methods = new Set(JSON.parse(listed.stdout));

  const unknown = [...called]
    .filter(([name]) => !methods.has(name))
    .map(([name, file]) => `${name} (${file})`);
  assert.deepEqual(unknown, [], 'called by the page, not in sp_bridge.METHODS');

  // `boot` is called by the worker itself when Python starts
  const unused = [...methods].filter((name) => !called.has(name) && name !== 'boot');
  assert.deepEqual(unused, [], 'in sp_bridge.METHODS, called by nothing in js/');
});

/** @param {string} directory @returns {Promise<string[]>} */
async function modules(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return modules(path);
      return entry.name.endsWith('.js') ? [path] : [];
    }),
  );
  return nested.flat();
}
