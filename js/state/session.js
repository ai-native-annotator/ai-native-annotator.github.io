/**
 * The page's state, and what opens, selects and keeps it. Views read S and call the actions
 * (here, and in runner.js, panel.js, generate.js); after a change, render() draws the page again.
 *
 *   S                 the open document as the page shows it: procedure, wave, item, step
 *   render / onRender the views draw themselves again (only the mode on screen, and the toolbar)
 *   open              a document with a procedure; the work kept in this browser is offered back
 *   select*           the wave, item (a sentence) and step being looked at
 *   changed           the results changed: graphs are asked for again, the work is kept
 */

import { py } from '../infra/py.js';
import { edited } from '../services/skill-files.js';
import { toast } from '../infra/dom.js';
import { workKey, getWork, putWork, dropWork, lastOpen } from '../infra/db.js';
import { t } from '../i18n/index.js';

/** The wave whose steps make the sentence graph (wave 0, generate, may come before it). */
export const SENTENCE_WAVE = 'sentence';
// the form of the work kept in this browser, as the bridge writes it (bridge/common.py SNAPSHOT)
const WORK_VERSION = 4;
/** Wave 0: umr_generate writes a whole sentence, convert loads it into the waves after it. */
export const GENERATE_WAVE = 'generate';

/**
 * The procedures, one per language: [{id, lang, label}]. The page's Python has the list
 * (bridge/sp_bridge.py SKILLSETS) and hands it over when it starts (app.js).
 */
export const SKILLSETS = [];

export const S = {
  mode: 'manual',         // 'manual' | 'expert' | 'apprentice' | 'moderate' (modes.js): which view is on screen
  generating: null,       // a whole-document generation at work (generateDocument): how far it is
  skillset: null, doc: null, docs: [], desc: null,
  docsListed: false,      // the documents were asked for (none is then really none: the page says how to add one)
  wave: null, item: 0, node: null,
  items: [], episode: null, detail: null,
  tab: 'graph', editing: false, hinting: false,
  running: 0, cancel: false,
  umr: null, umrStale: true, graphStamp: 0, graphs: new Map(),
  ai: {},                 // node key -> {history: [], proposal, verify}
  panel: {},              // "skillset|doc|item" -> the right pane's proposal for that sentence (user_panel)
  preview: null,          // {key, lines, graph}: the proposal's changes drawn on the UMR text and the graph
  live: new Map(),        // "wave|item|node" -> {kind: 'jev' | 'llm', model, round, questions, since}: a model at work
};

// A view draws itself again when the page's state changed. A mode's view (`mode`) is drawn only
// while that mode is on screen: the other modes' views are hidden and would be drawn for nobody.
const renderers = [];
export function onRender(fn, { mode = null } = {}) { renderers.push({ fn, mode }); }
export function render() {
  for (const r of renderers) if (!r.mode || r.mode === S.mode) r.fn();
}

/** The results changed: the assembled .umr and the drawn graphs are out of date. */
export function changed() {
  S.umrStale = true;
  S.graphStamp++;
  S.graphs.clear();
  scheduleSave();
}

// ------------------------------------------------------------------ keeping the work (infra/db.js)

let restoreAsker = null;
/** fn(kept record) -> Promise<'restore' | 'discard' | 'keep'>: what to do with the work kept in this browser. */
export function setRestoreAsker(fn) { restoreAsker = fn; }

let dirty = false;
let savePaused = true;          // while a document opens, until the person has chosen
let saveTimer = null;
let saving = null;

function savedMark(text) {
  const el = document.getElementById('saved');
  if (el) el.textContent = text;
}

function scheduleSave() {
  if (savePaused || !S.desc) return;
  dirty = true;
  savedMark('');                // shown again once this change is kept
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveNow(), 1500);
}

/**
 * Keep the open document's work in this browser: the bridge's snapshot of every step. Waits
 * while steps run (a snapshot then would hold up the Python they run in).
 */
export async function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!dirty || savePaused || !S.desc) return saving;
  if (S.running || saving) {
    saveTimer = setTimeout(() => saveNow(), 1500);
    return saving;
  }
  dirty = false;
  const key = workKey(S.skillset, S.doc);
  const meta = { skillset: S.skillset, doc: S.doc, wave: S.wave, item: S.item };
  saving = (async () => {
    try {
      const state = await py('snapshot');
      const nodes = Object.values(state.eps).flatMap((by) => Object.values(by)).flatMap((ep) => Object.values(ep.nodes));
      if (!nodes.length) {
        await dropWork(key);
        return;
      }
      await putWork(key, { ...meta, at: new Date().toISOString(), state,
        steps: nodes.filter((n) => n.status === 'ok').length, confirmed: nodes.filter((n) => n.confirmed).length });
      if (!dirty) savedMark(t('savedAt', { time: new Date().toLocaleTimeString().slice(0, 5) }));
    } catch (err) {
      dirty = true;
      console.warn('skillparse: could not keep the work', err);
    } finally {
      saving = null;
    }
  })();
  return saving;
}

/** The open document is being replaced (imported again): its changes not kept yet are dropped. */
export async function forgetChanges() {
  clearTimeout(saveTimer);
  saveTimer = null;
  dirty = false;
  await saving;
}

/** Sentence i's assembled graph (bridge.graph), cached until the results change. */
export async function sentenceGraph(i) {
  const key = `${S.skillset}|${S.doc}|${i}|${S.graphStamp}`;
  if (!S.graphs.has(key)) S.graphs.set(key, py('graph', { i }));
  try {
    return await S.graphs.get(key);
  } catch (err) {
    S.graphs.delete(key);
    throw err;
  }
}

export function status(text) {
  const el = document.getElementById('status');
  if (el) el.textContent = text;
}

export function nodeKey(w = S.wave, i = S.item, n = S.node) {
  return `${S.skillset}|${S.doc}|${w}|${i}|${n}`;
}

export function waveDesc(name = S.wave) {
  return S.desc?.waves.find((w) => w.name === name);
}

// ------------------------------------------------------------------ opening

export async function loadDocs() {
  S.docs = await py('docs');
  S.docsListed = true;
}

export async function open(skillset, doc) {
  if (dirty) await saveNow();           // the document being left
  await saving;
  savePaused = true;
  dirty = false;
  savedMark('');
  S.skillset = skillset;
  S.doc = doc;
  status(t('opening', { skillset, doc }));
  S.desc = await py('open', { skillset, doc });
  const loaded = S.desc.loaded;
  // this browser's edited versions of the skill files
  const files = edited(skillset);
  const problems = [];
  for (const [path, vs] of Object.entries(files)) {
    if (!vs.length) continue;
    const res = await py('write_file', { path, content: vs[vs.length - 1].content });
    if (!res.ok) problems.push(`${path}: ${res.problem}`);
  }
  if (Object.keys(files).length) S.desc = await py('describe');
  // a document opens on wave 1 (generate) when the procedure has it, else on its first wave
  S.wave = (S.desc.waves.find((w) => w.name === GENERATE_WAVE) || S.desc.waves[0]).name;
  S.item = 0;
  // the work kept in this browser for this document and procedure
  const key = workKey(skillset, doc);
  const kept = await getWork(key);
  let restored = false;
  if (kept?.state && kept.state.version !== WORK_VERSION) {
    await dropWork(key);            // kept by an earlier version of the page: it cannot be read
  } else if (kept?.state && restoreAsker) {
    const what = await restoreAsker(kept);
    if (what === 'restore') {
      status(t('restoring'));
      S.desc = await py('restore', { state: kept.state });
      if (S.desc.waves.some((w) => w.name === kept.wave)) S.wave = kept.wave;
      S.item = kept.item || 0;
      restored = true;
    } else if (what === 'discard') {
      await dropWork(key);
    }
  }
  S.node = null;
  S.detail = null;
  changed();
  await refresh();
  lastOpen({ skillset, doc });
  savePaused = false;
  if (restored) problems.unshift(t('restored', { steps: kept.steps, confirmed: kept.confirmed }));
  if (loaded && !restored) {
    const more = loaded.problems.length + loaded.more_problems;
    problems.unshift(t('loadedReport', { n: loaded.sentences, steps: loaded.steps, how: t(`loadedHow.${loaded.alignment}`) })
      + (loaded.merged ? ` ${t('loadedMerged', { n: loaded.merged })}` : '')
      + (more ? ` ${t('loadedProblems', { n: more, list: loaded.problems.slice(0, 3).join('; ') })}` : ''));
  }
  status(problems.length ? problems.join('; ') : t('ready'));
  if (loaded || restored) toast(problems[0], 9000);
}

/** No document is open any more (the last one was deleted): the page shows how to add one. */
export async function closeDocument() {
  await forgetChanges();
  Object.assign(S, { doc: null, desc: null, wave: null, item: 0, node: null, items: [], episode: null, detail: null, umr: null, preview: null });
  S.graphs.clear();
  S.graphStamp++;
  savedMark('');
  lastOpen(null);
  status(t('noDocument'));
  render();
}

export async function refresh({ detail = true } = {}) {
  if (!S.desc) return;
  S.items = await py('items', { w: S.wave });
  S.episode = await py('episode', { w: S.wave, i: S.item });
  if (S.node && !S.episode.nodes.some((n) => n.id === S.node)) S.node = null;
  if (!S.node && S.episode.nodes.length && !S.running) S.node = S.episode.nodes[0].id;
  S.detail = detail && S.node ? await py('node', { w: S.wave, i: S.item, nid: S.node }) : (detail ? null : S.detail);
  render();
}

let toSentences = false;
/** The modes that work sentence by sentence: the sentence wave is selected (once, however often this is asked while it is). */
export function useSentenceWave() {
  if (toSentences) return;
  toSentences = true;
  selectWave(SENTENCE_WAVE).finally(() => { toSentences = false; });
}

export async function selectWave(name) {
  S.wave = name;
  S.node = null;
  if (S.item >= (await py('items', { w: name })).length) S.item = 0;
  await refresh();
}

export async function selectItem(i) {
  S.item = i;
  S.node = null;
  S.editing = false;
  S.hinting = false;
  S.episode = await py('episode', { w: S.wave, i });
  const root = S.episode.nodes[0];
  if (root) S.node = root.id;
  await refresh();
}

export async function selectNode(id) {
  S.node = id;
  S.editing = false;
  S.hinting = false;
  S.detail = await py('node', { w: S.wave, i: S.item, nid: id });
  render();
}

export async function setWindow(variable, range) {
  S.desc = await py('set_window', { w: S.wave, var: variable, rng: range });
  render();
}

/** Make the shown item's episode again: its first step is pending. */
export async function startItem() {
  await py('start', { w: S.wave, i: S.item });
  changed();
  S.node = null;
  await refresh();
  const root = S.episode.nodes[0];
  if (root) await selectNode(root.id);
}

// ------------------------------------------------------------------ corrections

export async function saveOutput(output) {
  const r = await py('set_output', { w: S.wave, i: S.item, nid: S.node, output });
  changed();
  S.editing = false;
  S.hinting = false;
  await refresh();
  return r;
}

/** Something outside these actions changed the results (a document-level relation): redraw and keep. */
export async function afterChange() {
  changed();
  await refresh();
}

export async function resetNode(nid = S.node) {
  await py('reset', { w: S.wave, i: S.item, nid });
  changed();
  await refresh();
}

export async function assembled(autoAlign = true) {
  if (!S.umrStale && S.umr && S.umr.auto === autoAlign) return S.umr;
  S.umr = { ...(await py('render', { auto_align: autoAlign })), auto: autoAlign };
  S.umrStale = false;
  return S.umr;
}
