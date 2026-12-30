/** What Moderate mode remembers: on screen (ui), and for a document, in this browser (session). */

import { S, render } from '../../state/session.js';
import { keptValue, keepValue } from '../../infra/db.js';

/** AnCast++'s scores of two annotations of a document, as the table shows them. */
export const SCORES = ['sent', 'modal', 'temporal', 'coref', 'comp'];
/** The model that explains two annotators' differences, and the one a moderator words a decision to. */
export const COMPARE = 'compare_annotations';
export const CHANGE = 'global_change';

export const ui = {
  doc: '', summary: null, opening: null, groups: null, repo: null, base: '', keyword: null, busy: '', err: '', drawn: '',
  view: 'sentence',       // 'sentence': one sentence; 'document': the whole text with its document-level annotation
  whole: null,            // {key, graphs, per}: for the whole-document view, every sentence's graph and how the annotators stand to it
  split: Number(localStorage.getItem('skillparse_md_split')) || 56,      // how much of a sentence's height the graphs take, in percent
  vars: false,            // whether the whole text shows the variables after their words
  switching: false, asking: null, starting: false, other: false, fields: null, folded: false,
  detail: null,           // {key, d, g}: the sentence on screen: the other's changes of it, and its graph now
  shown: null,            // {key, pv}: the changes still open, tried on the sentence and drawn in colour
  pending: null,          // {key, list}: how many differences each sentence still has to decide
  hint: null,             // {i, key, text, busy, proposal, err}: a difference being decided in the moderator's own words
};

/**
 * What is compared and decided for a document, kept in this browser (infra/db.js: it is far too
 * much for localStorage):
 *
 *   src         where the merged version goes
 *   annotators  [{name, number, branch, url, sha, text}], each one's whole file
 *   base        the first annotator: the seed (see work.js); nobody chooses it
 *   taken       {sentence: {from, agreed, mark, edited}}: the sentence's seed (whose reading an
 *               undecided place has for now), whether everybody had the same, and whether the
 *               sentence was changed since
 *   closed      {sentence: {key: 'refused' | 'own' | 'model'}}: the differences decided without a
 *               change of the version: for the reading it already has ('refused': the other
 *               reading was not taken; 'model': a model decided so), or in the moderator's own words
 *   known       {sentence: {mark, keys}}: the differences the sentence had when it was last looked
 *               at, and what the sentence was then: a difference that appears after the moderator
 *               changed the sentence themselves is their decision, not one to make
 *   log         {sentence: [{stage, id, kind, where, current, options, choice, how, why, should, model, at}]}:
 *               what a model adjudicating decided, place by place (adjudicate.js)
 *   notes       {sentence: {key: {how, why, should}}}: what the model said of a place it left open
 *   points      {sentence: [{round, about, issue, suggestion, dismissed}]}: what its reviews pointed out
 *   against     the other annotator shown, when there are more than two
 *   remarks     what a model said about a sentence's differences
 *   merged      the pull request the merged version went into
 */
/** The mode is drawn again, whatever was drawn before. */
export const again = () => { ui.drawn = ''; render(); };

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
export const hash = (text) => { let n = 0; for (let k = 0; k < text.length; k++) n = (n * 31 + text.charCodeAt(k)) | 0; return n; };
export const resultText = (g) => `${g?.penman || ''}\n${g?.document || ''}`;

/** Sentence i's seed: the annotator whose reading its undecided places have for now. */
export const seedOf = (s, i) => s.taken?.[i]?.from || s.base || s.annotators[0].name;
/** The annotators other than sentence i's seed, and the one the pairwise scores and remarks are with. */
export const othersOf = (s, i) => s.annotators.map((a) => a.name).filter((n) => n !== seedOf(s, i));
export const otherOf = (s, i) => { const o = othersOf(s, i); return o.includes(s.against) ? s.against : o[0]; };
export const closedOf = (s, i) => s.closed?.[i] || {};
/** Two annotators in the order the comparison has them (the one listed first is A). */
export function ordered(s, x, y) {
  const names = s.annotators.map((a) => a.name);
  return names.indexOf(x) <= names.indexOf(y) ? [x, y] : [y, x];
}
/** The sentences the annotators do not all have the same. */
export const differing = () => (ui.summary?.sentences || []).map((x, k) => (x.same ? -1 : k)).filter((k) => k >= 0);
export const chosen = (s) => Object.fromEntries(Object.entries(s.taken).map(([k, v]) => [k, v.from]));
/** How many differences sentence i still has to decide (null: not counted yet). */
export const pendingAt = (i) => (ui.pending?.list ? ui.pending.list[i] || 0 : null);
