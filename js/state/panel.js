/**
 * The skills of the right pane (the registry's user_panel): run on a sentence, or on the whole
 * document, with the person's comment. The bridge builds the prompt and runs the tools
 * (bridge/panel.py); the changes a person picks are applied by the entry's review skill.
 */

import { py } from '../infra/py.js';
import { toast } from '../infra/dom.js';
import { llm, settings, modelFor } from '../services/models/index.js';
import { getLang, t } from '../i18n/index.js';
import { S, changed, refresh, status } from './session.js';
import { guarded, withSlot } from './runner.js';

/** A user_panel entry's title in the page's language ({zh, en} in the registry, or one string). */
export function panelTitle(e) {
  const tt = e?.title;
  if (tt && typeof tt === 'object') return tt[getLang()] || tt.zh || tt.en || e.name;
  return tt || e?.name || '';
}

export const panelKey = (i = S.item) => `${S.skillset}|${S.doc}|${i}`;

/**
 * Run a model skill of the right pane on sentence i with the person's comment: the bridge builds
 * its prompt from the registry entry's input; its tools (call_skill among them) go back to the
 * bridge. Returns the bridge's result ({output, preview, prompt, tool_calls}).
 */
export async function runPanel(name, i, comment, { pair, given } = {}) {
  return guarded(async (signal) => {
    const r = await askPanel(name, i, signal, { comment, pair, given });
    status('');
    return r;
  });
}

/** One user_panel model skill, asked to the end (its tools and one retry included). */
export async function askPanel(name, i, signal, { comment = '', upto, onTool, pair, given } = {}) {
  let r = await py('panel_start', { name, i, comment, ...(upto === undefined ? {} : { upto }), ...(pair ? { pair } : {}), ...(given ? { given } : {}) });
  while (r.need === 'llm') {
    const role = settings().roles[r.role] ? r.role : 'haiku';
    const model = modelFor(role);
    const what = upto === undefined || upto === i ? `#${i + 1}` : `#${i + 1}–${upto + 1}`;
    status(t('running', { what: `${what} ${name} · ${model}${r.retry ? ' · retry' : ''}` }));
    const out = await withSlot(() => llm({
      role, system: r.system, instructions: r.instructions, input: r.input, tools: r.tools || [],
      schema: r.schema, signal, callTool: (tool, args) => { onTool?.(tool); return py('panel_tool', { name, i, tool, args }); },
    }));
    r = await py('panel_complete', { name, i, output: out, model });
  }
  return r;
}

/** The changes a person picked, applied by the entry's review skill (apply_change); the steps follow. */
export async function applyPanel(name, i, changes) {
  const r = await py('apply_changes', { name, i, changes });
  // a node that went took the document-level relations that named it: said, one by one
  const lost = r?.doc_followed?.lost || [];
  if (lost.length) {
    toast(t('docLost', { n: lost.length, list: lost.map((x) => `${x.group}: (${x.source} :${x.relation} ${x.target})`).join('；') }), 12000);
  }
  changed();
  if (S.preview?.key === panelKey(i)) S.preview = null;
  await refresh();
  return r;
}

/**
 * The sentence (0-based) a change is about: the one it says (`sentence`), else the one of the
 * first variable it names; `fallback` when it names none, or one the document does not have.
 */
export function changeSentence(c, fallback) {
  const said = Number(c.sentence);
  const m = /"s(\d+)[A-Za-z]/.exec(JSON.stringify(c));
  const at = Number.isInteger(said) && said >= 1 ? said - 1 : m ? Number(m[1]) - 1 : -1;
  return at >= 0 && at < (S.desc?.doc?.sents?.length || 0) ? at : fallback;
}

/**
 * Changes applied each in its own sentence (changeSentence; `idx`: only these of them), the
 * sentences in order. Returns {results: Map index -> {ok, why}, problems}; a sentence that could
 * not be changed at all says why for each of its changes.
 */
export async function applyBySentence(name, changes, fallback, idx = changes.map((_, k) => k)) {
  const at = (k) => changeSentence(changes[k], fallback);
  const results = new Map();
  const problems = [];
  for (const i of [...new Set(idx.map(at))].sort((a, b) => a - b)) {
    const mine = idx.filter((k) => at(k) === i);
    try {
      const r = await applyPanel(name, i, mine.map((k) => changes[k]));
      r.applied.forEach((a, m) => results.set(mine[m], a));
      problems.push(...r.problems);
    } catch (err) {
      mine.forEach((k) => results.set(k, { ok: false, why: err.message }));
      problems.push(err.message);
    }
  }
  return { results, problems };
}

/** Sentence i's preview is over; true when there was one. */
export function clearPreview(i) {
  if (S.preview?.key !== panelKey(i)) return false;
  S.preview = null;
  return true;
}

/**
 * The changes picked (`idx`, their places in `changes`) tried on sentence i without changing it,
 * and kept as the sentence's preview (S.preview), which the views draw in color. `pv`: the answer
 * when it is already there; `still()`: false when the preview is not wanted any more. Returns
 * what the page's Python answered (preview_changes), or null when it was not kept.
 */
export async function previewPanel(name, i, changes, idx, { pv = null, still = null } = {}) {
  const got = pv || await py('preview_changes', { i, name, changes: idx.map((k) => changes[k]) });
  if (still && !still()) return null;
  S.preview = { key: panelKey(i), lines: got.lines, graph: got.graph, docLines: got.doc_lines || null, n: idx.length, stamp: Date.now() };
  return got;
}
