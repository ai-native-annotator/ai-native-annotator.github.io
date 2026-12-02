/* global importScripts, loadPyodide */
/**
 * The Python side of index.html, in a Web Worker.
 *
 * Loads Pyodide, writes SkillParseUMR's files into its file system under /sp
 * (data/skillparse/MANIFEST.json says which file here holds each path there), unpacks the vendored
 * penman and ancast, and answers {id, method, args} messages by calling sp_bridge.call(method, json).
 * The skills run here exactly as they run from the command line; nothing in the page evaluates them.
 *
 * The files are fetched while Pyodide loads, not after it: started together, they are all there
 * by the time Python is (measured on a slow link, fetching them afterwards cost most of a second).
 *
 * A classic worker on purpose: pyodide.js is a classic script (importScripts).
 */

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';
let call = null;
let pyodide = null;

function progress(text) {
  postMessage({ type: 'progress', text });
}

async function fetchOk(url, as = 'text') {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return as === 'buffer' ? res.arrayBuffer() : res.text();
}

/** Everything /sp is made of: the manifest, each source file's text, and the vendored wheels. */
async function fetchSources(root) {
  const manifest = JSON.parse(await fetchOk(`${root}MANIFEST.json`));
  const wheels = Promise.all(manifest.vendor.map((v) => fetchOk(root + v, 'buffer')));
  // {path under /sp: the file that holds it}; a file several paths share is fetched once
  const sources = [...new Set(Object.values(manifest.files))];
  const texts = new Map(await Promise.all(sources.map(async (src) => [src, await fetchOk(root + src)])));
  return { manifest, texts, wheels: await wheels };
}

async function boot(base) {
  const root = `${base}data/skillparse/`;
  const sources = fetchSources(root);
  sources.catch(() => {});                // reported below, once Pyodide is there to stop for it
  progress('loading Python (Pyodide) …');
  importScripts(`${PYODIDE}pyodide.js`);
  // PyYAML comes with the start: its download runs beside Pyodide's own
  const py = await loadPyodide({ indexURL: PYODIDE, packages: ['pyyaml'] });
  pyodide = py;

  const { manifest, texts, wheels } = await sources;
  const paths = Object.entries(manifest.files);
  progress(`copying ${paths.length} skill files …`);
  for (const [path, src] of paths) {
    const dest = `/sp/${path}`;
    py.FS.mkdirTree(dest.slice(0, dest.lastIndexOf('/')));
    py.FS.writeFile(dest, texts.get(src));
  }

  progress('unpacking penman, ancast …');
  py.FS.mkdirTree('/sp/vendor');
  for (const buf of wheels) py.unpackArchive(buf, 'zip', { extractDir: '/sp/vendor' });

  progress('starting the skills …');
  // the search tools read data/skillparse/resources/ from the site on their first call
  py.runPython(`import os; os.environ["SP_BASE"] = ${JSON.stringify(root)}`);
  py.runPython('import sys; sys.path.insert(0, "/sp/bridge")');
  const mod = py.pyimport('sp_bridge');
  call = (method, args) => JSON.parse(mod.call(method, JSON.stringify(args || {})));
  const res = call('boot', {});
  if (res.error) throw new Error(res.error);
  return { ...res.ok, pyodide: py.version };
}

self.onmessage = async ({ data }) => {
  const { id, method, args } = data;
  try {
    if (method === '__boot') {
      postMessage({ id, ok: await boot(args.base) });
      return;
    }
    if (!call) throw new Error('Python is not loaded yet');
    if (method === '__packages') {          // a Pyodide package something needs later (numpy, for AnCast)
      await pyodide.loadPackage(args.names);
      postMessage({ id, ok: true });
      return;
    }
    const res = call(method, args);
    postMessage({ id, ...res });
  } catch (err) {
    postMessage({ id, error: err?.message || String(err), trace: err?.stack || '' });
  }
};
