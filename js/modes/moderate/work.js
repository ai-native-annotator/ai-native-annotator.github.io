/**
 * Moderate mode: the merged version being made. It is a document of this page like any other (its
 * sentences are put in through wave 0, as generated ones are), and starts as one annotator's: the
 * base. Here: the comparison, a sentence put in from an annotator, the base changed, and how many
 * differences are still to decide.
 */

import { toast } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, render, sentenceGraph, afterChange, status } from '../../state/session.js';
import { py, loadPackages } from '../../infra/py.js';
import { t } from '../../i18n/index.js';
import { ui, session, keep, update, hash, resultText, baseOf, closedOf, differing, chosen, edited } from './state.js';

/** The annotations compared by AnCast++ in the page's Python (bridge/iaa.py), which needs numpy. */
export async function compare(annotators) {
  await loadPackages(['numpy']);
  return py('iaa_open', { annotations: annotators.map((a) => ({ name: a.name, text: a.text })) });
}

/** What the merged version has for these sentences right now, remembered: a later change is the moderator's. */
export async function stamp(list) {
  const marks = {};
  for (const i of list) marks[i] = hash(resultText(await sentenceGraph(i).catch(() => null)));
  update((s) => { for (const i of list) if (s.taken[i]) Object.assign(s.taken[i], { mark: marks[i], edited: false }); });
}

/**
 * Every sentence nobody put in yet is put in from the base (from the first annotator who has a
 * graph for it, when the base has none): the merged version starts as the base's annotation.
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
  await takeAll(summary);         // (a moderation begun before sentences started from a base had left some out)
}

/** Sentence i put in again from an annotator; what was decided in it is forgotten. */
async function put(i, name) {
  const s = session();
  const r = await py('iaa_take', { i, name, chosen: chosen(s), keep: edited(s).filter((k) => k !== i) });
  if (r.errors.length) throw new Error(r.errors.map((e) => `#${e.index} ${e.error}`).join('; '));
  update((x) => { x.taken[i] = { from: name, agreed: ui.summary.sentences[i].same }; if (x.closed) delete x.closed[i]; if (x.known) delete x.known[i]; for (const k of ['log', 'notes', 'points', 'reviews']) if (x[k]) delete x[k][i]; });
  return r;
}

/** Whether something was decided in sentence i: a change taken or made by hand, or a difference closed. */
export const touched = (s, i) => Boolean(s.taken[i]?.edited) || Object.keys(closedOf(s, i)).length > 0;

/** Another annotator becomes sentence i's base. What was decided in the sentence goes: the moderator is asked first. */
export async function take(i, name) {
  const s = session();
  if (touched(s, i) && !window.confirm(t('moSwitchLoses', { n: i + 1 }))) return;
  ui.busy = name;
  render();
  try {
    const r = await put(i, name);
    await afterChange();
    await stamp([i, ...r.again]);
    if (r.dropped.length) toast(t('moDropped', { n: r.dropped.length, list: r.dropped.slice(0, 3).join(' ') }), 9000);
  } catch (e) {
    toast(e.message, 9000);
  }
  ui.busy = '';
  ui.drawn = '';
  render();
}

/**
 * Another annotator becomes the base of the document: every sentence that differs and in which
 * nothing was decided yet is put in again from them; a sentence the moderator worked on keeps its
 * base (it can be changed there).
 */
export async function setBase(name) {
  const s = session();
  update((x) => { x.base = name; });
  const list = differing().filter((i) => baseOf(s, i) !== name && !touched(s, i) && ui.summary.sentences[i].has[name]);
  const kept = differing().filter((i) => baseOf(s, i) !== name && touched(s, i));
  const again = new Set();
  try {
    for (const [k, i] of list.entries()) {
      ui.busy = t('moTaking', { k: k + 1, n: list.length });
      render();
      (await put(i, name)).again.forEach((x) => again.add(x));
    }
    await afterChange();
    await stamp([...new Set([...list, ...again])]);
    if (kept.length) toast(t('moBaseKept', { n: kept.length, list: kept.slice(0, 8).map((i) => i + 1).join(', ') }), 9000);
  } catch (e) {
    toast(e.message, 9000);
  }
  ui.busy = '';
  ui.drawn = '';
  render();
}

/** How many differences each sentence still has to decide, counted again when the work or a decision changed. */
export async function countPending() {
  const s = session();
  if (!s || !ui.summary || ui.busy || S.running > 0) return;
  const list = differing().filter((i) => s.taken[i]);
  const key = JSON.stringify([S.doc, S.graphStamp, s.closed || {}, list.map((i) => baseOf(s, i))]);
  if (ui.pending?.key === key) return;
  ui.pending = { key, list: ui.pending?.list || null };
  const counted = await py('iaa_pending', {
    bases: Object.fromEntries(list.map((i) => [i, baseOf(s, i)])),
    closed: Object.fromEntries(Object.entries(s.closed || {}).map(([i, m]) => [i, Object.keys(m)])),
  }).catch(() => null);
  if (!counted || ui.pending.key !== key) return;
  ui.pending.list = counted;
  ui.drawn = '';
  render();
}
