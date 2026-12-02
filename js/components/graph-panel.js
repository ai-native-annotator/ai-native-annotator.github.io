/**
 * A sentence's graph as every mode shows it: its tokens, the drawing (graph-view.js) with the
 * selected step's part marked, and the document-level relations. A click on a box goes to the
 * step that made it, unless the mode asks for something else (onPick).
 */

import { h } from '../infra/dom.js';
import { t } from '../i18n/index.js';
import { S, SENTENCE_WAVE, render, selectItem, selectNode, selectWave } from '../state/session.js';
import { drawGraph } from './graph-view.js';

/** Go to the step that made a variable of the sentence graph (it is a node of the sentence wave). */
export async function goToMaker(g, v, tab = 'graph') {
  const n = g.nodes.find((x) => x.var === v);
  if (!n?.node) return;
  const sentenceWave = SENTENCE_WAVE;
  const item = S.item;
  if (S.wave !== sentenceWave) {
    await selectWave(sentenceWave);
    await selectItem(item);
  }
  S.tab = tab;
  await selectNode(n.node);
}

let fit = true;
/** Whether the drawing is fitted to the pane's width (the panel's own button switches it). */
export const graphFit = () => fit;

/** A sentence's graph with its tokens; onPick(variable) for a click on a box (default: go to its step). */
export function graphPanel(g, { onPick, onConcept, onSpan, onAttr, onEdge, docRelations = true, help = t('graphHelp') } = {}) {
  const tokens = h('div', { class: 'tokens' }, g.tokens.map((w, k) => h('span', { class: 'tok', 'data-k': k + 1 }, w, h('sub', { text: k + 1 }))));
  const onHover = (v) => {
    tokens.querySelectorAll('.tok.on').forEach((x) => x.classList.remove('on'));
    const n = v && g.nodes.find((x) => x.var === v);
    if (!n || !n.align || n.align === '0-0') return;
    const [lo, hi] = n.align.split('-').map(Number);
    for (let k = lo; k <= hi; k++) tokens.querySelector(`[data-k="${k}"]`)?.classList.add('on');
  };
  const sentenceWave = SENTENCE_WAVE;
  const mine = new Set(S.wave === sentenceWave && S.node ? g.nodes.filter((n) => n.node === S.node).map((n) => n.var) : []);
  const parts = [h('div', { class: 'graph-tools' },
    h('strong', { text: t('graphOf', { n: g.index }) }),
    h('span', { class: 'note', text: help }),
    h('span', { class: 'grow' }),
    h('button', { class: 'btn sm ghost', text: fit ? '100%' : t('fit'), onclick: () => { fit = !fit; render(); } })),
  tokens];
  if (g.error) parts.push(h('div', { class: 'err', text: g.error }));
  if (!g.nodes.length) {
    parts.push(h('div', { class: 'empty', text: t('noGraph') }));
  } else {
    parts.push(h('div', { class: `graph-wrap${fit ? ' fit' : ''}` },
      drawGraph(g, { highlight: mine, onPick: onPick || ((v) => goToMaker(g, v)), onHover, onConcept, onSpan, onAttr, onEdge })));
  }
  if (docRelations && g.doc.length) {
    const name = (x) => { const n = g.nodes.find((m) => m.var === x); return n ? `${x}/${n.concept}` : x; };
    parts.push(h('details', { open: S.wave !== sentenceWave },
      h('summary', { text: t('docRels', { n: g.doc.length }) }),
      h('div', {}, g.doc.map((r) => h('div', { class: 'doc-rel', text: `${r.group}: ${name(r.a)} :${r.rel} ${name(r.b)}` })))));
  }
  return h('div', { class: 'graph-panel' }, parts);
}
