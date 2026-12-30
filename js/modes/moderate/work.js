/**
 * Moderate mode: the new version being made. It is a document of this page like any other (its
 * sentences are put in through wave 0, as generated ones are). No annotation is its base: what the
 * annotators all have is in it, and every place they differ in is decided one by one. A graph
 * cannot have holes, so until a place is decided it reads as the first annotator has it (the
 * sentence's seed, seedOf), and the page shows it as undecided. Here: the comparison, the
 * sentences put in, and how many places are still to decide.
 */

import { toast } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, sentenceGraph, afterChange, status } from '../../state/session.js';
import { py, loadPackages } from '../../infra/py.js';
import { t } from '../../i18n/index.js';
import { ui, session, keep, update, hash, resultText, seedOf, closedOf, differing, chosen, again } from './state.js';

/** The annotations compared by AnCast++ in the page's Python (bridge/iaa.py), which needs numpy. */
export async function compare(annotators) {
  await loadPackages(['numpy']);
  return py('iaa_open', { annotations: annotators.map((a) => ({ name: a.name, text: a.text })) });
}

/** Every sentence's graph of the new version (null where there is none), kept until the work changes. */
export async function allGraphs() {
  const key = `${S.doc}|${S.graphStamp}`;
  if (ui.graphs?.key !== key) {
    const n = S.desc?.doc?.sents?.length || 0;
    ui.graphs = { key, list: Promise.all([...Array(n).keys()].map((i) => sentenceGraph(i).then((g) => (g?.nodes?.length ? g : null)).catch(() => null))) };
  }
  return ui.graphs.list;
}

/** What the merged version has for these sentences right now, remembered: a later change is the moderator's. */
export async function stamp(list) {
  const marks = {};
  for (const i of list) marks[i] = hash(resultText(await sentenceGraph(i).catch(() => null)));
  update((s) => { for (const i of list) if (s.taken[i]) Object.assign(s.taken[i], { mark: marks[i], edited: false }); });
}

/**
 * Every sentence not put in yet is put in as the first annotator has it (the first who has a
 * graph for it): the seed its undecided places read as.
 * Returns the sentences put in.
 */
export async function takeAll(summary) {
  const s = session();
  const names = [s.base || s.annotators[0].name, ...s.annotators.map((a) => a.name)];
  const todo = summary.sentences.map((x, i) => ({ i, from: names.find((n) => x.has[n]), same: x.same })).filter((x) => !s.taken[x.i] && x.from);
  for (const [k, x] of todo.entries()) {
    ui.busy = t('moTaking', { k: k + 1, n: todo.length });
    status(ui.busy);
    const r = await py('iaa_take', { i: x.i, name: x.from, chosen: chosen(s) });
    if (!r.errors.length) s.taken[x.i] = { from: x.from, agreed: x.same };
  }
  keep(s);
  ui.busy = '';
  await afterChange();
  await stamp(todo.map((x) => x.i));
  return todo.map((x) => x.i);
}

/** The comparison made again after the page was loaded again; decisions whose work was not kept are dropped. */
export async function reopenComparison(s) {
  const summary = await compare(s.annotators);
  const items = await py('items', { w: SENTENCE_WAVE });
  if (Object.keys(s.taken).length && items.every((x) => x.status === 'new')) update((x) => { x.taken = {}; x.closed = {}; });
  update((x) => { x.base = x.base || x.annotators[0].name; x.closed = x.closed || {}; });
  ui.summary = summary;
  await takeAll(summary);
}

/** Whether something was decided in sentence i: a reading taken or a change made by hand, or a place closed. */
const touched = (s, i) => Boolean(s.taken[i]?.edited) || Object.keys(closedOf(s, i)).length > 0;

/**
 * Sentence i started over: put in again as it was at the start, and everything decided in it (by
 * a person or a model) forgotten. The moderator is asked first when there is something to lose.
 */
export async function restart(i) {
  const s = session();
  if (touched(s, i) && !window.confirm(t('moRestartLoses', { n: i + 1 }))) return;
  ui.busy = t('moRestarting');
  again();
  try {
    const name = seedOf(s, i);
    const changed = Object.entries(s.taken).filter(([k, v]) => v.edited && Number(k) !== i).map(([k]) => Number(k));
    const r = await py('iaa_take', { i, name, chosen: chosen(s), keep: changed });
    if (r.errors.length) throw new Error(r.errors.map((e) => `#${e.index} ${e.error}`).join('; '));
    update((x) => {
      x.taken[i] = { from: name, agreed: ui.summary.sentences[i].same };
      for (const k of ['closed', 'settled', 'known', 'log', 'notes', 'reasons', 'points', 'reviews', 'rounds']) if (x[k]) delete x[k][i];
    });
    await afterChange();
    await stamp([i, ...r.again]);
  } catch (e) {
    toast(e.message, 9000);
  }
  ui.busy = '';
  again();
}

/** How many differences each sentence still has to decide, counted again when the work or a decision changed. */
export async function countPending() {
  const s = session();
  if (!s || !ui.summary || ui.busy || S.running > 0) return;
  const list = differing().filter((i) => s.taken[i]);
  const key = JSON.stringify([S.doc, S.graphStamp, s.closed || {}, list.map((i) => seedOf(s, i))]);
  if (ui.pending?.key === key) return;
  ui.pending = { key, list: ui.pending?.list || null };
  const counted = await py('iaa_pending', {
    bases: Object.fromEntries(list.map((i) => [i, seedOf(s, i)])),
    closed: Object.fromEntries(Object.entries(s.closed || {}).map(([i, m]) => [i, Object.keys(m)])),
  }).catch(() => null);
  if (!counted || ui.pending.key !== key) return;
  ui.pending.list = counted;
  again();
}
