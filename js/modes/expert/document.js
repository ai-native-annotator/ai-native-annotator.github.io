/**
 * Expert mode, the whole document at once (the "Whole document" button above the sentences).
 *
 *   above   the text, every sentence token by token; a sentence's number goes to that sentence
 *   below   every temporal and coreference relation of the document, changed, removed and added
 *           as in a sentence (a modal relation stays inside its sentence, and is shown there);
 *           then every sentence's UMR, closed until asked for
 *
 * Pointing at a relation, or at a concept or variable of the UMR, marks its words in the text;
 * pointing at a word marks the relations it is in. While a new relation is being made, clicking a
 * word names its node as the end being picked.
 */

import { h, clear, toast } from '../../infra/dom.js';
import { S, sentenceGraph } from '../../state/session.js';
import { documentRelations, ACROSS } from '../../components/relations.js';
import { t } from '../../i18n/index.js';
import { ui, docKey, total, hasGraph, remember } from './state.js';
import { sentenceLine, light, spanOf, editableUmr, closeBox } from '../../components/umr-edit.js';

/** Every sentence's graph (null where there is none yet), kept until the results change. */
async function graphsOf(key) {
  if (ui.whole?.key === key) return ui.whole.graphs;
  const graphs = await Promise.all([...Array(total()).keys()].map((i) => (hasGraph(i) ? sentenceGraph(i).catch(() => null) : null)));
  ui.whole = { key, graphs };
  return graphs;
}

/** Every sentence's UMR text, changed where it is written as in a sentence; made when first opened. */
function umrBlock(graphs) {
  const body = h('div', { class: 'fx-doc-umr-body' });
  const details = remember(h('details', { class: 'fx-umr fx-doc-umr' }, h('summary', { text: t('fxDocUmr') }), body), 'docUmr');
  const fill = () => {
    if (!details.open || body.childNodes.length) return;
    clear(body, h('div', { class: 'note fx-umr-help', text: t('fxUmrHelp') }), graphs.filter(Boolean).map((g) => [
      h('div', { class: 'fx-doc-umr-head', text: t('fxSentence', { n: g.index }) }),
      h('pre', { class: 'block' }, editableUmr(g), h('span', { class: 'fx-umr-doc', text: `\n\n${g.document || ''}` })),
    ]));
  };
  details.addEventListener('toggle', fill);
  fill();
  return details;
}

/** The whole-document view, drawn in `el`. `go(i)`: sentence i alone. */
export async function drawDocument(el, go) {
  const key = `${docKey()}|${S.graphStamp}`;
  if (ui.whole?.key !== key && !el.querySelector('.fx-article')) clear(el, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), '…'));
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
  const lightVars = (vars) => light((vars || []).map((v) => spanOf(byVar.get(v))).filter(Boolean));
  // which nodes a word belongs to: "<sentence>:<token>" -> their variables
  const atWord = new Map();
  for (const n of byVar.values()) {
    const p = spanOf(n);
    for (let k = p ? p.lo : 1; p && k <= p.hi; k++) atWord.set(`${p.s}:${k}`, [...(atWord.get(`${p.s}:${k}`) || []), n.var]);
  }

  const rels = documentRelations(graphs, { onHover: lightVars, onJump: go, open: ui.open.addRel, onToggle: (open) => { ui.open.addRel = open; el.querySelector('.fx-article')?.classList.toggle('picking', open); } });
  const below = h('div', { class: 'fx-doc-below' },
    h('h3', { class: 'fx-h', text: t('fxDocRels') }),
    h('div', { class: 'note', text: t('fxDocRelsHelp') }),
    rels.el, umrBlock(graphs));

  // a word of the text: its relations marked below while the pointer is on it; clicked, its node is
  // the end of the relation being made
  const nodesAt = (tok) => atWord.get(`${tok.closest('.fx-sentence').dataset.s}:${tok.dataset.k}`) || [];
  const markRows = (vars) => below.querySelectorAll('.fx-rel').forEach((row) => row.classList.toggle('on', vars.includes(row.dataset.a) || vars.includes(row.dataset.b)));
  const article = h('div', { class: 'fx-article' }, (S.desc?.doc?.sents || []).map((s, i) => h('div', { class: `fx-art-row${graphs[i] ? '' : ' new'}` },
    h('button', { class: 'btn sm link fx-art-num', title: t('fxJump', { n: i + 1 }), text: String(i + 1), onclick: () => go(i) }),
    sentenceLine(s.index, graphs[i]?.tokens || s.tokens, s.text))));
  article.addEventListener('mouseover', (e) => { const tok = e.target.closest?.('.fx-tok'); if (tok) markRows(nodesAt(tok)); });
  article.addEventListener('mouseleave', () => markRows([]));
  article.addEventListener('click', (e) => {
    const tok = e.target.closest?.('.fx-tok');
    if (!tok || !ui.open.addRel) return;
    // of several nodes on one word, the one with the fewest words is the word itself
    const vars = nodesAt(tok).filter((v) => byVar.get(v).concept !== 'name')
      .sort((a, b) => (spanOf(byVar.get(a)).hi - spanOf(byVar.get(a)).lo) - (spanOf(byVar.get(b)).hi - spanOf(byVar.get(b)).lo));
    if (!vars.length) { toast(t('fxNoNodeHere'), 4000); return; }
    rels.offer(vars[0]);
  });

  const made = graphs.filter(Boolean);
  const count = made.reduce((n, g) => n + g.doc.filter((r) => ACROSS.includes(r.group)).length, 0);
  // what was scrolled to stays where it was when a change draws the view again
  const was = [el.querySelector('.fx-article')?.scrollTop || 0, el.querySelector('.fx-doc-below')?.scrollTop || 0];
  clear(el,
    h('div', { class: 'fx-title' }, h('strong', { text: t('fxWhole') }),
      h('span', { class: 'note', text: t('fxWholeNote', { made: made.length, n: total(), rels: count }) })),
    article, below);
  article.classList.toggle('picking', ui.open.addRel);
  [article.scrollTop, below.scrollTop] = was;
}
