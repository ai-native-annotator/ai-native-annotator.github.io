/**
 * Moderate mode, the whole document at once (the "Whole document" button above the sentences):
 * the document-level annotation of every sentence in one place, read against the text.
 *
 *   text     the document, its sentences together, token by token (components/text-view.js, as
 *            the expert mode shows it); a sentence's number goes to that sentence
 *   below    every document-level relation of the new version, a pane each for temporal,
 *            coreference and modal, in the order of the sentences. Each end is its variable and
 *            the words it stands for. A relation the annotators all have is a plain row; a place
 *            they differ in is decided right there, as in a sentence (sentence.js placeCard)
 *
 * Pointing at a relation, or at any variable, marks its words in the text and brings them into
 * view; pointing at a word marks the relations it is in.
 */

import { h, clear, loading } from '../../infra/dom.js';
import { S, selectItem } from '../../state/session.js';
import { py } from '../../infra/py.js';
import { relationRow, endChip, sentenceOfVar, wordsOf } from '../../components/relations.js';
import { articleView } from '../../components/text-view.js';
import { t, tOr } from '../../i18n/index.js';
import { ui, session, seedOf, closedOf, differing, again } from './state.js';
import { allGraphs } from './work.js';
import { placeCard, byPlace, isDocument, closeSettled, noteOwn, setNodes, lightWords } from './sentence.js';

const GROUPS = ['temporal', 'coref', 'modal'];

/** Sentence i alone. */
function go(i) {
  ui.view = 'sentence';
  selectItem(i);
  again();
}

/** For every sentence that differs: its document-level differences from the other annotators (iaa_overview's items). */
async function differences(s, key) {
  if (ui.whole?.key === key) return ui.whole.per;
  const per = {};
  const was = JSON.stringify(s.closed || {});
  const graphs = await allGraphs();
  for (const i of differing().filter((k) => s.taken[k])) {
    // (what the moderator's own change of a sentence made different is their decision: sentence.js noteOwn)
    noteOwn(i, graphs[i], await py('iaa_keys', { i, base: seedOf(s, i) }));
    const d = await py('iaa_overview', { i, closed: Object.keys(closedOf(session(), i)), seed: seedOf(s, i) });
    const base = seedOf(s, i);
    // (a difference only the seed has is a place decided otherwise than the seed reads it)
    per[i] = d.items.filter((x) => isDocument(x) && x.who.some((w) => w !== base));
    closeSettled(i, per[i]);
  }
  ui.whole = { key, per };
  // (what was closed on the way is counted, and drawn, in another round)
  if (JSON.stringify(session().closed || {}) !== was) setTimeout(again);
  return per;
}

export async function drawDocument(el) {
  const s = session();
  const key = `${S.doc}|${S.graphStamp}|${JSON.stringify(s.closed || {})}|${JSON.stringify(Object.values(s.taken).map((x) => x.from))}`;
  if (ui.whole?.key !== key && !el.querySelector('.fx-article')) clear(el, loading(t('moComparing')));
  let graphs;
  let per;
  try {
    [graphs, per] = [await allGraphs(), await differences(s, key)];
  } catch (err) {
    clear(el, h('div', { class: 'err', text: err.message }));
    return;
  }
  if (ui.view !== 'document' || S.mode !== 'moderate' || ui.whole?.key !== key) return;

  const { el: article, byVar, nodesAt } = articleView(graphs, go);
  setNodes(byVar);
  const now = session();
  const names = h('span', { class: 'note md-legend' }, now.annotators.map((a, k) => h('span', { class: `md-legend-who who-c${k + 1}` }, a.name, h('sup', { class: `who who-${k + 1}`, text: String(k + 1) }), ' ')));
  const text = (v) => wordsOf(byVar.get(v)) || byVar.get(v)?.concept || '';
  const conceptOf = (v) => byVar.get(v)?.concept;
  let open = 0;

  /** A place the annotators differ in (its readings: `group`), at its two ends; decided as in a sentence. */
  const differing_ = (i, group) => {
    const [, a, b] = group[0].at;
    const done = group.every((x) => closedOf(now, i)[x.key]);
    if (!done) open += 1;
    const where = h('span', { class: 'md-where md-rel-ends' }, endChip(a, text(a), i + 1), h('span', { class: 'note', text: '→' }), endChip(b, text(b), i + 1));
    const row = h('div', { class: `fx-rel md-rel-diff${done ? ' closed' : ''}`, 'data-a': a, 'data-b': b, 'data-s': i + 1 },
      h('button', { class: 'btn sm link fx-rel-at', title: t('fxGoSent', { n: i + 1 }), text: t('fxOtherSent', { n: i + 1 }), onclick: () => go(i) }),
      h('ul', { class: 'md-change-list' }, placeCard(now, i, group, where)));
    row.addEventListener('mouseenter', () => lightWords([a, b]));
    row.addEventListener('mouseleave', () => lightWords([]));
    return row;
  };

  const panes = GROUPS.map((group) => {
    let count = 0;
    let left = 0;
    const rows = graphs.flatMap((g, i) => {
      if (!g) return [];
      const places = byPlace((per[i] || []).filter((x) => x.at[0] === group));
      const at = (r) => places.find(([x]) => x.base !== null && x.at[1] === r.a && x.at[2] === r.b && x.base === `:${r.rel}`);
      const mine = g.doc.filter((r) => r.group === group);
      count += mine.length;
      left += places.filter((p) => p.some((x) => !closedOf(now, i)[x.key])).length;
      return [
        ...mine.map((r) => (at(r) ? differing_(i, at(r)) : relationRow(r, g.index, { edit: false, here: null, onHover: lightWords, onJump: go, conceptOf }))),
        // what only other annotators have there
        ...places.filter(([x]) => x.base === null).map((p) => differing_(i, p)),
      ];
    });
    return h('div', { class: 'fx-rel-group', 'data-group': group },
      h('div', { class: 'fx-rel-name' }, tOr(`fxGroup.${group}`, group), h('span', { class: 'fx-rel-count', text: ` ${count}` }),
        left ? h('span', { class: 'md-left-n md-group-left', title: t('moLeft', { n: left }), text: String(left) }) : null),
      h('div', { class: 'fx-rel-rows' }, rows.length ? rows : h('div', { class: 'note', text: t('fxGroupNone') })));
  });
  const below = h('div', { class: 'fx-doc-below' }, h('div', { class: 'fx-rels fx-doc-rels md-doc-rels' }, panes));

  // a word of the text: the relations it is in are marked below while the pointer is on it
  const markRows = (vars) => below.querySelectorAll('.fx-rel').forEach((row) => row.classList.toggle('on', vars.includes(row.dataset.a) || vars.includes(row.dataset.b)));
  article.addEventListener('mouseover', (e) => { const tok = e.target.closest?.('.fx-tok'); if (tok) markRows(nodesAt(tok)); });
  article.addEventListener('mouseleave', () => markRows([]));
  // the text scrolled: each pane goes to the relations of the sentence now at its top
  let quiet = Date.now() + 400;
  article.addEventListener('scroll', () => {
    if (Date.now() < quiet) return;
    const top = article.getBoundingClientRect().top;
    const first = [...article.children].find((row) => row.getBoundingClientRect().bottom > top + 4);
    const n = Number(first?.dataset.s) || 1;
    for (const pane of below.querySelectorAll('.fx-rel-rows')) {
      const rows = [...pane.querySelectorAll(':scope > [data-s]')];
      const to = rows.find((x) => Number(x.dataset.s) >= n) || rows[rows.length - 1];
      if (to) pane.scrollTop += to.getBoundingClientRect().top - pane.getBoundingClientRect().top - 2;
    }
  });
  // (pointing at a relation brings its words into view: the panes do not answer that move)
  below.addEventListener('mouseover', (e) => { if (sentenceOfVar(e.target.closest?.('.fx-rel')?.dataset.b)) quiet = Date.now() + 500; });

  const was = [...el.querySelectorAll('.fx-article, .fx-rel-rows')].map((x) => x.scrollTop);
  const showVars = h('input', { type: 'checkbox', checked: Boolean(ui.vars), class: 'fx-show-vars' });
  showVars.addEventListener('change', () => { ui.vars = showVars.checked; article.classList.toggle('vars', showVars.checked); });
  article.classList.toggle('vars', Boolean(ui.vars));
  const total = graphs.filter(Boolean).reduce((n, g) => n + g.doc.length, 0);
  clear(el,
    h('div', { class: 'fx-top' }, h('div', { class: 'fx-title' }, h('strong', { text: t('moWhole') }),
      h('span', { class: open ? 'warn md-whole-left' : 'note md-whole-left', text: t(open ? 'moWholeNote' : 'moWholeDone', { rels: total, n: open }) }),
      h('span', { class: 'grow' }), names, h('label', { class: 'fx-show' }, showVars, t('moShowVars')))),
    ui.busy ? loading(ui.busy, { sm: true }) : null,
    article, below);
  [...el.querySelectorAll('.fx-article, .fx-rel-rows')].forEach((x, k) => { x.scrollTop = was[k] || 0; });
}
