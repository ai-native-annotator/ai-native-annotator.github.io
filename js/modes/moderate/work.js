/**
 * Adjudicate mode: the merged version being made. It is a document of this page like any other
 * (its sentences are put in through wave 0, as generated ones are), and starts as one annotator's:
 * the base. Here:
 *
 *   compare, takeAll, take, setBase   the comparison, and whole sentences put in from an annotator
 *   countPoints                       every sentence's points (bridge iaa_overview), counted
 *                                     again when the draft changed; a change nobody recorded is
 *                                     the adjudicator's own
 *   decide                            points settled: the changes that give the draft a reading
 *                                     applied, and each point's decision recorded
 *   adjudicate, adjudicateAll         a model decides every point of a sentence (user_panel
 *                                     adjudicate), and its decisions are applied to the draft
 *   chat, go                          the chat that changes the draft (the expert mode's), and
 *                                     sentence i on screen
 */

import { toast } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, render, selectItem, afterChange, status } from '../../state/session.js';
import { askPanel, applyPanel, CHANGE } from '../../state/panel.js';
import { guarded } from '../../state/runner.js';
import { settings } from '../../services/models/index.js';
import { createChat } from '../../components/change-chat.js';
import { py, loadPackages } from '../../infra/py.js';
import { t } from '../../i18n/index.js';
import { ui, session, keep, update, total, names, baseOf, differing, chosen, openAt, ADJUDICATE } from './state.js';

/** Sentence i alone in the middle (from the final document too). */
export async function go(i) {
  if (i < 0 || i >= total()) return;
  const back = ui.view !== 'sentence';
  ui.view = 'sentence';
  if (i !== S.item) await selectItem(i);
  else if (back) render();
}

export const chat = createChat({ total, go });

/** The annotations compared by AnCast++ in the page's Python (bridge/iaa.py), which needs numpy. */
export async function compare(annotators) {
  await loadPackages(['numpy']);
  return py('iaa_open', { annotations: annotators.map((a) => ({ name: a.name, text: a.text })) });
}

/**
 * Every sentence nobody put in yet is put in from the base (from the first annotator who has a
 * graph for it, when the base has none): the merged version starts as the base's annotation.
 */
export async function takeAll(summary) {
  const s = session();
  const order = [s.base || s.annotators[0].name, ...names(s)];
  const todo = summary.sentences.map((x, i) => ({ i, from: order.find((n) => x.has[n]), same: x.same })).filter((x) => !s.taken[x.i] && x.from);
  if (!todo.length) return;
  for (const [k, x] of todo.entries()) {
    ui.busy = t('moTaking', { k: k + 1, n: todo.length });
    status(ui.busy);
    const r = await py('iaa_take', { i: x.i, name: x.from, chosen: chosen(s) });
    if (!r.errors.length) s.taken[x.i] = { from: x.from, agreed: x.same };
  }
  keep(s);
  ui.busy = '';
  await afterChange();
}

/** The comparison made again after the page was loaded again; decisions whose work was not kept are dropped. */
export async function reopenComparison(s) {
  const summary = await compare(s.annotators);
  const items = await py('items', { w: SENTENCE_WAVE });
  const lost = Object.keys(s.taken).length && items.every((x) => x.status === 'new');
  update((x) => {
    if (lost) Object.assign(x, { taken: {}, decisions: {}, keys: {}, verdicts: {} });
    x.base = x.base || x.annotators[0].name;
    for (const k of ['decisions', 'keys', 'verdicts']) x[k] = x[k] || {};
    // (what earlier versions of the page kept: differences closed one by one against one other annotator)
    for (const k of ['closed', 'known', 'remarks', 'against']) delete x[k];
  });
  ui.summary = summary;
  await takeAll(summary);
}

/** Whether something was decided in sentence i. */
export const touched = (s, i) => Object.keys(s.decisions?.[i] || {}).length > 0;

/** Sentence i put in again from an annotator; what was decided in it is forgotten. */
async function put(i, name) {
  const s = session();
  const kept = Object.keys(s.decisions || {}).map(Number).filter((k) => k !== i && touched(s, k));
  const r = await py('iaa_take', { i, name, chosen: chosen(s), keep: kept });
  if (r.errors.length) throw new Error(r.errors.map((e) => `#${e.index} ${e.error}`).join('; '));
  update((x) => {
    x.taken[i] = { from: name, agreed: ui.summary.sentences[i].same };
    for (const k of [i, ...r.again]) { delete x.decisions[k]; delete x.keys[k]; delete x.verdicts[k]; }
  });
  return r;
}

/** Sentence i starts again as another annotator's. What was decided in it goes: the adjudicator is asked first. */
export async function take(i, name) {
  const s = session();
  if (touched(s, i) && !window.confirm(t('moSwitchLoses', { n: i + 1 }))) return;
  ui.busy = name;
  render();
  try {
    const r = await put(i, name);
    await afterChange();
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
 * nothing was decided yet is put in again from them; a sentence already worked on keeps its own.
 */
export async function setBase(name) {
  const s = session();
  update((x) => { x.base = name; });
  const other = differing().filter((i) => baseOf(s, i) !== name);
  const list = other.filter((i) => !touched(s, i) && ui.summary.sentences[i].has[name]);
  const kept = other.filter((i) => touched(s, i));
  try {
    for (const [k, i] of list.entries()) {
      ui.busy = t('moTaking', { k: k + 1, n: list.length });
      render();
      await put(i, name);
    }
    await afterChange();
    if (kept.length) toast(t('moBaseKept', { n: kept.length, list: kept.slice(0, 8).map((i) => i + 1).join(', ') }), 9000);
  } catch (e) {
    toast(e.message, 9000);
  }
  ui.busy = '';
  ui.drawn = '';
  render();
}

// ------------------------------------------------------------------ the points

// decisions being applied and recorded: the draft is not looked at for the adjudicator's own changes meanwhile
let deciding = 0;

/**
 * A point whose draft changed since it was last looked at, with no decision that says so, was
 * changed by the adjudicator (by hand, or in the chat): that is their decision of it.
 */
function noteOwnChanges(list) {
  const s = session();
  let dirty = false;
  list.forEach((points, i) => {
    const before = s.keys[i];
    const now = Object.fromEntries(points.map((p) => [p.id, p.current.key]));
    for (const p of points) {
      const rec = s.decisions[i]?.[p.id];
      if (before && p.id in before && before[p.id] !== p.current.key && rec?.result !== p.current.key) {
        (s.decisions[i] ||= {})[p.id] = { take: 'own', by: 'person', result: p.current.key };
        dirty = true;
      }
    }
    if (JSON.stringify(before) !== JSON.stringify(now)) { s.keys[i] = now; dirty = true; }
  });
  if (dirty) keep(s);
}

/** Every sentence's points, asked again when the draft changed. */
export async function countPoints() {
  const s = session();
  if (!s || !ui.summary || ui.busy || deciding) return;
  const key = `${S.doc}|${S.graphStamp}`;
  if (ui.overview?.key === key) return;
  ui.overview = { key, list: ui.overview?.list || null };
  const list = await py('iaa_overview').catch(() => null);
  if (ui.overview.key !== key || deciding) return;            // the draft changed meanwhile: it is asked again
  if (!list) { ui.overview.key = ''; return; }
  ui.overview.list = list;
  noteOwnChanges(list);
  ui.drawn = '';
  render();
}

/**
 * Points of sentence i settled. picks: [{id, take, ops, why, by, model, blocked}]: the changes
 * (ops) are applied to the draft in one go, and each point's decision is recorded with what the
 * draft has there afterwards. A reading the changes did not give the draft stays to decide, with
 * the reason. Returns how many points were settled.
 */
export async function decide(i, picks) {
  deciding++;
  try {
    const ops = picks.flatMap((x) => x.ops || []);
    const applied = ops.length ? (await applyPanel(CHANGE, i, ops)).applied : [];
    const now = (await py('iaa_points', { i })).points;
    const byId = new Map(now.map((p) => [p.id, p]));
    let at = 0;
    let done = 0;
    update((s) => {
      const recs = (s.decisions[i] ||= {});
      for (const x of picks) {
        const mine = applied.slice(at, at + (x.ops?.length || 0));
        at += x.ops?.length || 0;
        const p = byId.get(x.id);
        if (!p) { delete recs[x.id]; done++; continue; }      // the annotators all have what the draft has there now
        const want = p.readings[x.take]?.key;
        const missed = want !== undefined && want !== p.current.key;
        const why = missed ? x.blocked || mine.filter((a) => !a.ok).map((a) => a.why).join('; ') || t('moNotTaken') : '';
        recs[x.id] = { take: x.take, why: x.why || '', by: x.by, ...(x.model ? { model: x.model } : {}), result: p.current.key, ...(missed ? { failed: why } : {}) };
        if (!missed && x.take !== 'unsure') done++;
      }
      s.keys[i] = Object.fromEntries(now.map((p) => [p.id, p.current.key]));
    });
    return done;
  } finally {
    deciding--;
    ui.drawn = '';
    if (ui.overview) ui.overview.key = '';
    render();
  }
}

/** One sentence's points decided by a model: its answer read against the points as they are now, and applied. */
async function ask(i, signal) {
  const before = (await py('iaa_points', { i })).points;
  if (!before.length) return;
  ui.asking.set(i, 0);
  delete ui.failed[i];
  render();
  try {
    const r = await askPanel(ADJUDICATE, i, signal, { onTool: () => { ui.asking.set(i, (ui.asking.get(i) || 0) + 1); } });
    const fresh = new Map((await py('iaa_points', { i })).points.map((p) => [p.id, p]));
    const who = names(session());
    const picks = [];
    for (const d of Array.isArray(r.output?.decisions) ? r.output.decisions : []) {
      const p = fresh.get(before[Number(d?.point) - 1]?.id);
      if (!p || picks.some((x) => x.id === p.id)) continue;
      const said = String(d.take ?? '').trim();
      // a name written a little differently is still that annotator's
      let take = who.find((n) => n.toLowerCase() === said.toLowerCase()) || said.toLowerCase();
      let ops = [];
      if (who.includes(take)) {
        if (p.readings[take]) ops = p.take[take] || [];
        else take = 'unsure';                                  // that annotator has no such place
      } else if (take === 'new') {
        ops = (Array.isArray(d.changes) ? d.changes : []).filter((c) => c && typeof c === 'object' && c.op);
        if (!ops.length) take = 'unsure';
      } else if (take !== 'either') take = 'unsure';
      picks.push({ id: p.id, take, ops, why: String(d.why || ''), by: 'model', model: r.model, blocked: p.why?.[take] });
    }
    await decide(i, picks);
    update((s) => { s.verdicts[i] = { summary: String(r.output?.summary || ''), model: r.model }; });
  } finally {
    ui.asking.delete(i);
  }
}

const aborted = (err) => S.cancel || err?.name === 'AbortError';

/** A model adjudicates sentence i (again: every point as it is now). */
export async function adjudicate(i) {
  await guarded(async (signal) => {
    try {
      await ask(i, signal);
      status('');
    } catch (err) {
      if (!aborted(err)) ui.failed[i] = err.message;
      status(`${t('error')}: ${err.message}`);
    }
  });
  ui.drawn = '';
  render();
}

/** The sentences a model has not been through yet and that have something to decide. */
export const waiting = (s = session()) => differing().filter((i) => !s.verdicts?.[i] && openAt(i, s) > 0);

/** A model adjudicates every such sentence, a few at a time. */
export async function adjudicateAll() {
  const queue = waiting();
  const n = queue.length;
  if (!n) return;
  let done = 0;
  await guarded(async (signal) => {
    const worker = async () => {
      while (queue.length && !S.cancel) {
        const i = queue.shift();
        try {
          await ask(i, signal);
        } catch (err) {
          if (aborted(err) || [401, 402, 403].includes(err?.status)) { queue.length = 0; if (!aborted(err)) ui.failed[i] = err.message; break; }   // asking again would not help
          ui.failed[i] = err.message;
        }
        done++;
        ui.drawn = '';
        render();
      }
    };
    await Promise.all(Array.from({ length: Math.min(n, Math.max(1, settings().concurrency)) }, worker));
    status(t('moAskedAll', { done, n }));
  });
  ui.drawn = '';
  render();
}
