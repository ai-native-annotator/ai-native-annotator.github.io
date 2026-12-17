/**
 * Expert mode, the whole document at once (the "Whole document" button above the sentences).
 *
 *   top      the look-ups (a person's own tool calls)
 *   text     the document, its sentences together: each a line, token by token (a node's variable
 *            is written small after its words); a sentence's number goes to that sentence
 *   below    every temporal and every coreference relation of the document, the two groups side
 *            by side, each in a pane that scrolls by itself; each end is its variable and words.
 *            They are changed, removed and added as in a sentence
 *   bottom   folded: every sentence's graph, changed where it is written as in a sentence, with
 *            its modal relations (a modal relation stays inside its sentence)
 *
 * The panes move together. Scrolling the text brings each pane below to the relations, and the
 * graph, of the sentence now at the top of the text. Pointing at an end of a relation brings the
 * text to that end's sentence.
 *
 * Pointing at a relation, or at a concept or variable of a graph, marks its words in the text;
 * clicking a variable, or a word of the text, marks every place its node is written (its graph,
 * where it is named again, the relations it is in). Pointing at a word marks the relations it is
 * in. While a new relation is being made, clicking a word names its node as the end being picked.
 */

import { h, clear, toast, loading } from '../../infra/dom.js';
import { S, sentenceGraph } from '../../state/session.js';
import { documentRelations, relationsBlock, sentenceOfVar, ACROSS } from '../../components/relations.js';
import { t } from '../../i18n/index.js';
import { ui, docKey, total, hasGraph } from './state.js';
import { sentenceLine, lightVars, spanOf, editableUmr, closeBox, markSame } from './edit.js';
import { toolsBlock } from './tools.js';

/** Every sentence's graph (null where there is none yet), kept until the results change. */
async function graphsOf(key) {
  if (ui.whole?.key === key) return ui.whole.graphs;
  const graphs = await Promise.all([...Array(total()).keys()].map((i) => (hasGraph(i) ? sentenceGraph(i).catch(() => null) : null)));
  ui.whole = { key, graphs };
  return graphs;
}

/** A sentence's graph and its modal relations, under its number. */
function sentenceUmr(g, onHover, go) {
  return h('div', { class: 'fx-art-umr fx-umr', 'data-s': g.index },
    h('button', { class: 'btn sm link fx-art-num', title: t('fxJump', { n: g.index }), text: t('fxOtherSent', { n: g.index }), onclick: () => go(g.index - 1) }),
    h('pre', { class: 'block', 'data-umr': g.index }, editableUmr(g)),
    g.doc.some((r) => r.group === 'modal') ? relationsBlock(g, { edit: true, groups: ['modal'], onHover }) : null);
}

/** The whole-document view, drawn in `el`. `go(i)`: sentence i alone. */
export async function drawDocument(el, go) {
  const key = `${docKey()}|${S.graphStamp}`;
  if (ui.whole?.key !== key && !el.querySelector('.fx-article')) clear(el, loading());
  let graphs;
  try {
    graphs = await graphsOf(key);
  } catch (err) {
    clear(el, h('div', { class: 'err', text: err.message }));
    return;
  }
  if (ui.view !== 'document' || S.mode !== 'expert' || key !== `${docKey()}|${S.graphStamp}`) return;
  closeBox();

  const byVar = new Map(graphs.filter(Boolean).flatMap((g) => g.nodes.map((n) => [n.var, n])));
  const lightThese = lightVars(byVar);
  // of several nodes on one word, the one with the fewest words is the word itself
  const width = (n) => spanOf(n).hi - spanOf(n).lo;
  const narrowFirst = (list) => list.filter((n) => n && n.concept !== 'name' && spanOf(n)).sort((x, y) => width(x) - width(y));
  // which nodes a word belongs to: "<sentence>:<token>" -> their variables
  const atWord = new Map();
  for (const n of byVar.values()) {
    const p = spanOf(n);
    for (let k = p ? p.lo : 1; p && k <= p.hi; k++) atWord.set(`${p.s}:${k}`, [...(atWord.get(`${p.s}:${k}`) || []), n.var]);
  }

  const rels = documentRelations(graphs, { onHover: lightThese, onJump: go, open: ui.open.addRel, onToggle: (open) => { ui.open.addRel = open; el.querySelector('.fx-article')?.classList.toggle('picking', open); } });
  const below = h('div', { class: 'fx-doc-below' },
    h('div', { class: 'fx-doc-head' }, h('h3', { class: 'fx-h', text: t('fxDocRels') }), h('span', { class: 'note', text: t('fxDocRelsHelp') })),
    rels.el);
  // every sentence's graph and modal relations, folded at the bottom: made when opened
  const umr = h('details', { class: 'fx-doc-umr', open: Boolean(ui.open.docUmr) },
    h('summary', { text: t('fxDocUmr', { n: graphs.filter(Boolean).length }) }),
    ui.open.docUmr ? h('div', { class: 'fx-doc-umr-body' }, graphs.filter(Boolean).map((g) => sentenceUmr(g, lightThese, go))) : null);
  umr.addEventListener('toggle', () => { if (umr.open !== Boolean(ui.open.docUmr)) { ui.open.docUmr = umr.open; ui.drawn = ''; drawDocument(el, go); } });

  // a word of the text: its relations marked below while the pointer is on it; clicked, its node is
  // the end of the relation being made
  const nodesAt = (tok) => atWord.get(`${tok.closest('.fx-sentence').dataset.s}:${tok.dataset.k}`) || [];
  const markRows = (vars) => below.querySelectorAll('.fx-rel').forEach((row) => row.classList.toggle('on', vars.includes(row.dataset.a) || vars.includes(row.dataset.b)));
  const article = h('div', { class: 'fx-article' }, (S.desc?.doc?.sents || []).map((s, i) => h('div', { class: `fx-art-row${graphs[i] ? '' : ' new'}`, 'data-s': s.index },
    h('button', { class: 'btn sm link fx-art-num', title: t('fxJump', { n: i + 1 }), text: String(i + 1), onclick: () => go(i) }),
    sentenceLine(s.index, graphs[i]?.tokens || s.tokens, s.text))));
  // a node's variable, written small after the last of its words (the smallest node of a word first)
  for (const n of narrowFirst([...byVar.values()])) {
    const p = spanOf(n);
    const tok = article.querySelector(`.fx-art-row .fx-sentence[data-s="${p.s}"] [data-k="${p.hi}"]`);
    if (tok) tok.dataset.vars = tok.dataset.vars ? `${tok.dataset.vars} ${n.var}` : n.var;
  }
  article.addEventListener('mouseover', (e) => { const tok = e.target.closest?.('.fx-tok'); if (tok) markRows(nodesAt(tok)); });
  article.addEventListener('mouseleave', () => markRows([]));
  article.addEventListener('click', (e) => {
    const tok = e.target.closest?.('.fx-art-row .fx-tok');
    if (!tok) return;
    const vars = narrowFirst(nodesAt(tok).map((v) => byVar.get(v))).map((n) => n.var);
    if (!vars.length) { if (ui.open.addRel) toast(t('fxNoNodeHere'), 4000); return; }
    // while a relation is being made the word is one of its ends; else every place its node is written is marked
    if (ui.open.addRel) rels.offer(vars[0]);
    else markSame(vars[0], byVar.get(vars[0]));
  });

  const made = graphs.filter(Boolean);
  const count = made.reduce((n, g) => n + g.doc.filter((r) => ACROSS.includes(r.group)).length, 0);
  // the panes move together: the text scrolled, each pane below goes to the sentence now at its
  // top; an end of a relation pointed at, the text goes to that end's sentence. Neither answers
  // the other's move (`quiet`), and a pane scrolled under a resting pointer moves nothing (`moved`)
  const PANES = '.fx-article, .fx-rel-rows, .fx-doc-umr-body';
  let quiet = Date.now() + 400;
  let moved = 0;
  const follow = () => {
    if (Date.now() < quiet) return;
    moved = Date.now();
    const top = article.getBoundingClientRect().top;
    const first = [...article.children].find((row) => row.getBoundingClientRect().bottom > top + 4);
    const s = Number(first?.dataset.s) || 1;
    for (const pane of el.querySelectorAll('.fx-rel-rows, .fx-doc-umr-body')) {
      const rows = [...pane.querySelectorAll(':scope > [data-s]')];
      const to = rows.find((x) => Number(x.dataset.s) >= s) || rows[rows.length - 1];
      if (to) pane.scrollTop += to.getBoundingClientRect().top - pane.getBoundingClientRect().top - 2;
    }
  };
  let waiting = false;
  article.addEventListener('scroll', () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; follow(); });
  });
  below.addEventListener('mouseover', (e) => {
    const n = sentenceOfVar(e.target.closest?.('.fx-end[data-var]')?.dataset.var);
    const row = n && article.querySelector(`.fx-art-row[data-s="${n}"]`);
    if (!row || Date.now() - moved < 300) return;
    const a = article.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    if (r.top >= a.top && r.bottom <= a.bottom) return;         // (it is in sight already)
    quiet = Date.now() + 500;
    article.scrollTop += r.top - a.top - a.height / 3;
  });
  // what was scrolled to stays where it was when a change draws the view again
  const was = [...el.querySelectorAll(PANES)].map((x) => x.scrollTop);
  const showVars = h('input', { type: 'checkbox', checked: Boolean(ui.open.vars), class: 'fx-show-vars' });
  showVars.addEventListener('change', () => { ui.open.vars = showVars.checked; article.classList.toggle('vars', showVars.checked); });
  clear(el,
    h('div', { class: 'fx-top' },
      h('div', { class: 'fx-title' }, h('strong', { text: t('fxWhole') }),
        h('span', { class: 'note', text: t('fxWholeNote', { made: made.length, n: total(), rels: count }) }),
        h('span', { class: 'grow' }), h('label', { class: 'fx-show' }, showVars, t('fxShowVars'))),
      toolsBlock(S.item)),
    article, below, umr);
  article.classList.toggle('picking', ui.open.addRel);
  article.classList.toggle('vars', Boolean(ui.open.vars));
  const now = [...el.querySelectorAll(PANES)];
  if (now.length === was.length) now.forEach((x, k) => { x.scrollTop = was[k]; });
  else article.scrollTop = was[0] || 0;
}
