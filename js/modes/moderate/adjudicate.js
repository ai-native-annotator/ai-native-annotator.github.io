/**
 * Moderate mode: a model adjudicates. It is given the guidelines (as tools) and decides, sentence
 * by sentence and in stages, between what the annotators have; a person then reads what it
 * decided and the few places it still doubts.
 *
 *   0  the nodes of the annotations are paired (AnCast, in the page's Python); what all the
 *      annotators have the same is already in the merged version
 *   1  concept      a node all of them have, under different concepts: the model picks one
 *   2  nodes        the nodes not all of them have, all in one question: keep or leave out
 *   3  attributes   attributes and alignments of the nodes they share
 *   4  relations    relations between shared nodes that not all have, or label differently
 *   5  document     document-level relations, by the pairing of the nodes over the whole document
 *   6  review       the sentence as decided is read again: at most three places that may still be
 *                   wrong (the annotators can be wrong together); it can be read again, any number of rounds
 *
 * Every stage is one call (bridge: iaa_questions gives the places, the registry's user_panel
 * `adjudicate` decides them). What it takes from another annotator is applied at once, so the
 * next stage is asked about the sentence as it then is. Each decision is kept (session().log), a
 * place it says nobody got right stays open for the person, with what the model said.
 */

import { toast } from '../../infra/dom.js';
import { S, status } from '../../state/session.js';
import { runPanel, applyPanel } from '../../state/panel.js';
import { py } from '../../infra/py.js';
import { t } from '../../i18n/index.js';
import { ui, session, update, CHANGE, seedOf, closedOf, again } from './state.js';

export const STAGES = ['concept', 'nodes', 'attributes', 'relations', 'document'];
const ADJUDICATE = 'adjudicate';
const REVIEW = 'adjudicate_review';
/** A review names at most this many places. */
const POINTS = 3;

const progress = (i, what) => { ui.busy = t('moAutoAt', { n: i + 1, what }); status(ui.busy); again(); };

/** One stage of one sentence: asked, decided, applied. Returns how many places were decided. */
async function stage(i, name) {
  const base = seedOf(session(), i);
  const ask = () => py('iaa_questions', { i, stage: name, base, closed: Object.keys(closedOf(session(), i)) });
  const q = await ask();
  if (!q.questions.length) return 0;
  progress(i, t(`moStage.${name}`));
  const r = await runPanel(ADJUDICATE, i, '', { given: { stage: name, candidates: q.candidates, questions: q.text } });
  const decisions = Array.isArray(r?.output?.decisions) ? r.output.decisions : [];
  // what each place came to: an annotator's reading taken, the reading the version already has kept, nobody right, or not answered
  const entries = q.questions.map((place, k) => {
    const d = decisions.find((x) => Number(x.n) === k + 1);
    const option = d ? place.options.find((o) => o.who.includes(String(d.choice))) : null;
    const how = !d ? 'unanswered' : option ? 'taken' : d.choice === 'current' || place.same.includes(String(d.choice)) ? 'kept' : 'neither';
    return { place, option, entry: { stage: name, id: place.id, kind: place.kind, where: place.where, current: place.current, same: place.same,
      options: place.options.map((o) => ({ who: o.who, value: o.value })), choice: d ? String(d.choice) : null, how,
      why: d?.why || '', should: d?.should_be || '', model: r.model || '', round: session().rounds?.[i] || 1, at: Date.now() } };
  });
  // the changes taken are applied together, each place knowing which of them are its own
  const taken = entries.filter((e) => e.option);
  const changes = taken.flatMap((e) => e.option.changes);
  if (changes.length) {
    update((s) => { if (s.known) delete s.known[i]; });           // (what differs afterwards is not the person's own decision)
    const res = await applyPanel(CHANGE, i, changes).catch((err) => ({ applied: changes.map(() => ({ ok: false, why: err.message })) }));
    let at = 0;
    for (const e of taken) {
      const mine = res.applied.slice(at, at + e.option.changes.length);
      at += e.option.changes.length;
      const failed = mine.find((a) => !a.ok);
      if (failed) Object.assign(e.entry, { how: 'failed', why: `${e.entry.why} (${failed.why})`.trim() });
    }
  }
  // a place decided is closed under every key it has: the ones asked about, and the ones it has
  // now that the merged version changed (another annotator's different value there is not asked again)
  const decided = new Set(entries.filter((e) => e.entry.how === 'taken' || e.entry.how === 'kept').map((e) => e.place.id));
  const keys = entries.filter((e) => decided.has(e.place.id)).flatMap((e) => e.place.options.flatMap((o) => o.keys));
  const after = decided.size ? await py('iaa_questions', { i, stage: name, base, closed: [] }).catch(() => ({ questions: [] })) : { questions: [] };
  keys.push(...after.questions.filter((x) => decided.has(x.id)).flatMap((x) => x.options.flatMap((o) => o.keys)));
  // why the model decided a place so is kept with the place (under its name, and every key it has), to be read where it was decided
  const reasons = {};
  for (const e of entries.filter((x) => decided.has(x.place.id))) {
    const value = e.entry.how === 'taken' ? e.option.value : e.entry.current;
    const mine = [...e.place.options.flatMap((o) => o.keys), ...after.questions.filter((x) => x.id === e.place.id).flatMap((x) => x.options.flatMap((o) => o.keys))];
    for (const k of [...mine, `@${e.place.id}`]) reasons[k] = { why: e.entry.why, value: value ?? null, who: e.entry.how === 'taken' ? e.option.who : e.entry.same, model: e.entry.model };
  }
  update((s) => {
    s.closed = { ...(s.closed || {}), [i]: { ...Object.fromEntries(keys.map((k) => [k, 'model'])), ...(s.closed?.[i] || {}) } };
    s.reasons = { ...(s.reasons || {}), [i]: { ...(s.reasons?.[i] || {}), ...reasons } };
    s.log = { ...(s.log || {}), [i]: [...(s.log?.[i] || []), ...entries.map((e) => e.entry)] };
    // a place nobody got right stays open, and says what the model said
    const notes = { ...(s.notes?.[i] || {}) };
    for (const e of entries.filter((x) => x.entry.how === 'neither' || x.entry.how === 'failed')) {
      for (const k of e.place.options.flatMap((o) => o.keys)) notes[k] = { how: e.entry.how, why: e.entry.why, should: e.entry.should };
    }
    s.notes = { ...(s.notes || {}), [i]: notes };
  });
  return decided.size;
}

/** The sentence as it now is, read once more: at most three places that may still be wrong. */
export async function review(i) {
  const s = session();
  const earlier = (s.points?.[i] || []).map((p) => `- round ${p.round}: ${p.about}: ${p.issue}${p.dismissed ? ' (the adjudicator looked at it and left it)' : ''}`).join('\n');
  const round = Math.max(0, ...(s.points?.[i] || []).map((p) => p.round), ...(s.reviews?.[i] ? [s.reviews[i]] : [])) + 1;
  progress(i, t('moStage.review', { n: round }));
  const g = await py('graph', { i });
  const r = await runPanel(REVIEW, i, '', { given: { adjudicated: g.text, earlier: earlier || '(this is the first round)' } });
  const points = (Array.isArray(r?.output?.points) ? r.output.points : []).slice(0, POINTS)
    .map((p) => ({ round, about: String(p.about || ''), issue: String(p.issue || ''), suggestion: String(p.suggestion || ''), model: r.model || '' }));
  update((x) => {
    x.points = { ...(x.points || {}), [i]: [...(x.points?.[i] || []), ...points] };
    x.reviews = { ...(x.reviews || {}), [i]: round };
  });
  return points.length;
}

/**
 * The model adjudicates these sentences, one after the other: every stage, then one review. It
 * stops at the first sentence that cannot be asked (no key, a model's error), which says why.
 */
export async function adjudicate(list) {
  if (ui.busy || S.running > 0) return;
  let decided = 0;
  let done = 0;
  try {
    for (const i of list) {
      if (S.cancel && done) break;
      for (const name of STAGES) decided += await stage(i, name);
      await review(i);
      done++;
    }
    status(t('moAutoDone', { n: done, k: decided }));
  } catch (err) {
    toast(t('moAutoStopped', { e: err.message }), 9000);
  }
  ui.busy = '';
  again();
}

/**
 * The model adjudicates a sentence once more: what it decided before is open again (what a person
 * decided stays), and every stage is asked anew on the sentence as it now is.
 */
export async function adjudicateAgain(i) {
  if (ui.busy || S.running > 0) return;
  update((s) => {
    const c = s.closed?.[i] || {};
    for (const k of Object.keys(c)) if (c[k] === 'model') delete c[k];
    if (s.notes) delete s.notes[i];
    if (s.known) delete s.known[i];
    s.rounds = { ...(s.rounds || {}), [i]: (s.rounds?.[i] || 1) + 1 };
  });
  await adjudicate([i]);
}

/** One more round of review of a sentence, asked for by the person. */
export async function reviewAgain(i) {
  if (ui.busy || S.running > 0) return;
  try {
    const n = await review(i);
    status(t('moReviewDone', { n }));
  } catch (err) {
    toast(t('moAutoStopped', { e: err.message }), 9000);
  }
  ui.busy = '';
  again();
}

/** A place the review pointed out has been looked at. */
export function dismiss(i, k) {
  update((s) => { if (s.points?.[i]?.[k]) s.points[i][k].dismissed = true; });
  again();
}
