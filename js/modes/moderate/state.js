/** What the Adjudicate mode remembers: on screen (ui), and for a document, in this browser (session). */

import { S } from '../../state/session.js';
import { keptValue, keepValue } from '../../infra/db.js';

/** AnCast++'s scores of two annotations of a document, as the table shows them. */
export const SCORES = ['sent', 'modal', 'temporal', 'coref', 'comp'];
/** The model skill that decides the points of a sentence (registry user_panel). */
export const ADJUDICATE = 'adjudicate';

/**
 * How a point was settled, each with a colour of its own (css: --m-<mode>):
 *
 *   majority   the merged version has what most of the annotators have
 *   minority   it has what fewer have, against the others
 *   pick       no majority (two annotators, or a tie): one reading was picked
 *   either     the readings are equally acceptable: the draft stays as it is
 *   new        none of the readings: the model wrote what it should be
 *   human      none of the readings: the adjudicator changed it by hand or in the chat
 *   open       nobody decided yet (or the model could not tell)
 */
export const MODES = ['majority', 'minority', 'pick', 'either', 'new', 'human', 'open'];

export const ui = {
  doc: '', view: 'sentence', summary: null, opening: null, groups: null, repo: null, base: '', keyword: null, busy: '', err: '', drawn: '', sideDrawn: '',
  switching: false, starting: false, other: false, fields: null,
  local: [],              // .umr files picked from this computer, before an adjudication starts: [{file, name, text}]
  localName: '',          // the name typed for their document
  folded: new Set(),      // the annotators whose column is folded
  overview: null,         // {key, list}: every sentence's points (without their changes), for the list and the final document
  detail: null,           // {key, i, points, texts, g}: the sentence on screen
  whole: null,            // {key, graphs}: every sentence's graph, for the final document
  asking: new Map(),      // the sentences a model is adjudicating now: index -> how many things it looked up
  failed: {},             // {sentence: why the model's adjudication of it failed}
  loading: '',            // the sentence being fetched
  agreement: false,       // which folding parts are open
  open: { graph: false, rels: true, chat: true },
};

/**
 * What is compared and decided for a document, kept in this browser (infra/db.js: it is far too
 * much for localStorage):
 *
 *   src         where the merged version goes ({owner, repo, base, path}); null for annotations
 *               read from files of this computer
 *   annotators  [{name, number, branch, url, sha, text}], each one's whole file
 *   base        the annotator the merged version starts as
 *   taken       {sentence: {from, agreed}}: whose annotation the sentence started as
 *   decisions   {sentence: {point id: {take, why, by, model, result, failed}}}: how a point was
 *               settled. take: an annotator's name, 'new', 'either', 'unsure' (a model), 'keep' or
 *               'own' (a person). result: what the draft had there once it was done: a draft
 *               that has something else now was changed since
 *   keys        {sentence: {point id: what the draft had there when it was last looked at}}: a
 *               change that nobody recorded is the adjudicator's own (by hand, or in the chat)
 *   verdicts    {sentence: {summary, model}}: what the model said about the sentence as a whole
 *   merged      the pull request the merged version went into
 */
export const session = (id = S.doc) => keptValue(`moderation:${id}`);
export const keep = (s, id = S.doc) => { keepValue(`moderation:${id}`, s); };
export function update(fn) {
  const s = session();
  if (!s) return null;
  fn(s);
  keep(s);
  return s;
}

export const pct = (x) => (x === null || x === undefined ? '–' : (x * 100).toFixed(1));
export const total = () => S.desc?.doc?.sents?.length || 0;
export const names = (s) => s.annotators.map((a) => a.name);
/** A model as a service names it (anthropic/claude-…), without the service. */
export const modelName = (model) => String(model || '').split('/').pop();

/** The annotator sentence i started as. */
export const baseOf = (s, i) => s.taken?.[i]?.from || s.base || s.annotators[0].name;
/** The sentences the annotators do not all have the same. */
export const differing = () => (ui.summary?.sentences || []).map((x, k) => (x.same ? -1 : k)).filter((k) => k >= 0);
export const chosen = (s) => Object.fromEntries(Object.entries(s.taken).map(([k, v]) => [k, v.from]));

/** The decision that stands for a point: the one recorded, unless the draft has something else there now. */
export function standing(s, i, p) {
  const rec = s?.decisions?.[i]?.[p.id];
  return rec && rec.result === p.current.key ? rec : null;
}

/** The readings of a point, alike ones together: [{key, text, names}], the most shared first; then who has no such place. */
export function readingsOf(p) {
  const groups = [];
  const none = [];
  for (const [name, r] of Object.entries(p.readings)) {
    if (!r) { none.push(name); continue; }
    const g = groups.find((x) => x.key === r.key);
    if (g) g.names.push(name); else groups.push({ key: r.key, text: r.text, names: [name] });
  }
  groups.sort((a, b) => b.names.length - a.names.length);
  return { groups, none };
}

/** How a point is settled now (one of MODES), from what the draft has there and the decision that stands. */
export function modeOf(p, rec) {
  const { groups } = readingsOf(p);
  const voters = groups.reduce((n, g) => n + g.names.length, 0);
  const mine = groups.find((g) => g.key === p.current.key)?.names.length || 0;
  // a place the draft does not have at all (an unreadable annotation, a relation to a node it lacks) is nobody's change
  const placed = !/^(doc\?|unreadable)\|/.test(p.id);
  if (!rec) return placed && voters && !mine ? 'human' : 'open';
  if (rec.take === 'unsure' || rec.failed) return 'open';
  if (rec.take === 'either') return 'either';
  if (!mine) return rec.by === 'model' ? 'new' : 'human';
  const most = Math.max(0, ...groups.filter((g) => g.key !== p.current.key).map((g) => g.names.length));
  return voters < 3 || mine === most ? 'pick' : mine > most ? 'majority' : 'minority';
}

/** Sentence i's points as the overview has them (null: not counted yet). */
export const pointsAt = (i) => (ui.overview?.list ? ui.overview.list[i] || [] : null);
/** How many points of sentence i are still open (null: not counted yet). */
export function openAt(i, s = session()) {
  const list = pointsAt(i);
  return list && list.filter((p) => modeOf(p, standing(s, i, p)) === 'open').length;
}

/** How many points of the document each mode has: {mode: n}. */
export function tally(s = session()) {
  const out = Object.fromEntries(MODES.map((m) => [m, 0]));
  (ui.overview?.list || []).forEach((list, i) => list.forEach((p) => { out[modeOf(p, standing(s, i, p))]++; }));
  return out;
}
