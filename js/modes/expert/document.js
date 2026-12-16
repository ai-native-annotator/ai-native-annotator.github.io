/**
 * Expert mode, the whole document at once (the "Whole document" button above the sentences).
 *
 *   top     the look-ups (a person's own tool calls), staying there
 *   above   the document, sentence by sentence: its text token by token (a node's variable is
 *           written small after its words), then its graph, changed where it is written as in a
 *           sentence, and its modal relations, each event as its variable and concept (a modal
 *           relation stays inside its sentence). The graphs can be folded away; a sentence's
 *           number goes to that sentence
 *   below   after all the sentences, every temporal and coreference relation of the document,
 *           each end as its variable and words: changed, removed and added as in a sentence
 *
 * Pointing at a relation, or at a concept or variable of a graph, marks its words in the text;
 * clicking a variable, or a word of the text, marks every place its node is written (its graph,
 * where it is named again, the relations it is in). Pointing at a word marks the relations it is
 * in. While a new relation is being made, clicking a word names its node as the end being picked.
 */

import { h, clear, toast } from '../../infra/dom.js';
import { S, sentenceGraph } from '../../state/session.js';
import { documentRelations, relationsBlock, ACROSS } from '../../components/relations.js';
import { t } from '../../i18n/index.js';
import { ui, docKey, total, hasGraph } from './state.js';
import { sentenceLine, light, spanOf, editableUmr, closeBox, markSame } from './edit.js';
import { toolsBlock } from './tools.js';

/** Every sentence's graph (null where there is none yet), kept until the results change. */
async function graphsOf(key) {
  if (ui.whole?.key === key) return ui.whole.graphs;
  const graphs = await Promise.all([...Array(total()).keys()].map((i) => (hasGraph(i) ? sentenceGraph(i).catch(() => null) : null)));
  ui.whole = { key, graphs };
  return graphs;
}

/** A sentence's graph and its modal relations, under its text. */
function sentenceUmr(g, lightVars) {
  return h('div', { class: 'fx-art-umr fx-umr', 'data-s': g.index },
    h('pre', { class: 'block', 'data-umr': g.index }, editableUmr(g)),
    g.doc.some((r) => r.group === 'modal') ? relationsBlock(g, { edit: true, groups: ['modal'], onHover: lightVars }) : null);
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
    rels.el);

  // a word of the text: its relations marked below while the pointer is on it; clicked, its node is
  // the end of the relation being made
  const nodesAt = (tok) => atWord.get(`${tok.closest('.fx-sentence').dataset.s}:${tok.dataset.k}`) || [];
  const markRows = (vars) => below.querySelectorAll('.fx-rel').forEach((row) => row.classList.toggle('on', vars.includes(row.dataset.a) || vars.includes(row.dataset.b)));
  const article = h('div', { class: 'fx-article' }, (S.desc?.doc?.sents || []).map((s, i) => [h('div', { class: `fx-art-row${graphs[i] ? '' : ' new'}` },
    h('button', { class: 'btn sm link fx-art-num', title: t('fxJump', { n: i + 1 }), text: String(i + 1), onclick: () => go(i) }),
    sentenceLine(s.index, graphs[i]?.tokens || s.tokens, s.text)),
  graphs[i] && ui.open.docUmr ? sentenceUmr(graphs[i], lightVars) : null]));
  // a node's variable, written small after the last of its words (the smallest node of a word first)
  for (const n of [...byVar.values()].filter((x) => x.concept !== 'name' && spanOf(x)).sort((x, y) => (spanOf(x).hi - spanOf(x).lo) - (spanOf(y).hi - spanOf(y).lo))) {
    const p = spanOf(n);
    const tok = article.querySelector(`.fx-art-row .fx-sentence[data-s="${p.s}"] [data-k="${p.hi}"]`);
    if (tok) tok.dataset.vars = tok.dataset.vars ? `${tok.dataset.vars} ${n.var}` : n.var;
  }
  article.addEventListener('mouseover', (e) => { const tok = e.target.closest?.('.fx-tok'); if (tok) markRows(nodesAt(tok)); });
  article.addEventListener('mouseleave', () => markRows([]));
  article.addEventListener('click', (e) => {
    const tok = e.target.closest?.('.fx-art-row .fx-tok');
    if (!tok) return;
    // of several nodes on one word, the one with the fewest words is the word itself
    const vars = nodesAt(tok).filter((v) => byVar.get(v).concept !== 'name')
      .sort((a, b) => (spanOf(byVar.get(a)).hi - spanOf(byVar.get(a)).lo) - (spanOf(byVar.get(b)).hi - spanOf(byVar.get(b)).lo));
    if (!vars.length) { if (ui.open.addRel) toast(t('fxNoNodeHere'), 4000); return; }
    // while a relation is being made the word is one of its ends; else every place its node is written is marked
    if (ui.open.addRel) rels.offer(vars[0]);
    else markSame(vars[0], byVar.get(vars[0]));
  });

  const made = graphs.filter(Boolean);
  const count = made.reduce((n, g) => n + g.doc.filter((r) => ACROSS.includes(r.group)).length, 0);
  // what was scrolled to stays where it was when a change draws the view again
  const was = [el.querySelector('.fx-article')?.scrollTop || 0, el.querySelector('.fx-doc-below')?.scrollTop || 0];
  const toggle = (name, label) => {
    const box = h('input', { type: 'checkbox', checked: Boolean(ui.open[name]), class: `fx-show-${name}` });
    box.addEventListener('change', () => { ui.open[name] = box.checked; ui.drawn = ''; drawDocument(el, go); });
    return h('label', { class: 'fx-show' }, box, label);
  };
  clear(el,
    h('div', { class: 'fx-top' },
      h('div', { class: 'fx-title' }, h('strong', { text: t('fxWhole') }),
        h('span', { class: 'note', text: t('fxWholeNote', { made: made.length, n: total(), rels: count }) }),
        h('span', { class: 'grow' }), toggle('docUmr', t('fxShowUmr')), toggle('vars', t('fxShowVars'))),
      toolsBlock(S.item)),
    article, below);
  article.classList.toggle('picking', ui.open.addRel);
  article.classList.toggle('vars', Boolean(ui.open.vars));
  [article.scrollTop, below.scrollTop] = was;
}
