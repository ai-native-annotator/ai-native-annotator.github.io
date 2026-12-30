/**
 * The text of a document as a person points at it, for every mode that shows an annotation beside
 * its words.
 *
 *   sentenceLine     a sentence written token by token, so that a node's words can be marked in it
 *   spanOf           the place a node is aligned to
 *   light, lightVars the words marked (of given places, or of nodes), in whichever sentences are on screen
 *   articleView      the whole document, a line a sentence, each node's variable after its words
 *   refVars          the variables written in a text made places to point at, each with the words
 *                    it stands for written after it
 */

import { h } from '../infra/dom.js';
import { S } from '../state/session.js';
import { t } from '../i18n/index.js';
import { sentenceOfVar, wordsOf } from './relations.js';

const isZh = () => S.desc?.doc?.lang === 'zh';

/** A sentence, token by token (`tokens`; without them, its plain text): `index` is its number in the document. */
export function sentenceLine(index, tokens, text) {
  return tokens?.length
    ? h('div', { class: 'fx-sentence', 'data-s': index }, tokens.flatMap((w, k) => [k && !isZh() ? ' ' : null, h('span', { class: 'fx-tok', 'data-k': k + 1, text: w })]))
    : h('div', { class: 'fx-sentence', 'data-s': index, text: text || '' });
}

/** The place a node is aligned to: {s: its sentence's number, lo, hi}; null for a node aligned to nothing. */
export function spanOf(n) {
  const s = sentenceOfVar(n?.var);
  if (!s || !n.align || n.align === '0-0') return null;
  const [lo, hi] = n.align.split('-').map(Number);
  return { s, lo, hi };
}

/**
 * These places ([{s, lo, hi}]) marked in the sentences on screen, and nothing else. Where the text
 * scrolls in a box of its own (the whole document), the first of them is brought into view.
 */
export function light(places) {
  const root = document.getElementById('focus');
  if (!root) return;
  root.querySelectorAll('.fx-tok.on').forEach((x) => x.classList.remove('on'));
  let first = null;
  for (const p of places) {
    const line = root.querySelector(`.fx-sentence[data-s="${p.s}"]`);
    if (!line) continue;
    for (let k = p.lo; k <= p.hi; k++) {
      const tok = line.querySelector(`[data-k="${k}"]`);
      if (tok) { tok.classList.add('on'); first = first || tok; }
    }
  }
  const box = first?.closest('.fx-article');
  if (box) {
    const r = first.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 3;
  }
}

/** For the nodes `byVar` (Map variable -> node): a function that marks the words of the variables it is given. */
export const lightVars = (byVar) => (vars) => light((vars || []).map((v) => spanOf(byVar.get(v))).filter(Boolean));

/**
 * The whole document: every sentence a line, token by token, under its number (`go(i)`: that
 * sentence alone); a node's variable is written small after the last of its words (shown when the
 * box has the class "vars"). graphs: each sentence's graph (null for one that has none yet).
 *
 *   el           the box (.fx-article), which scrolls by itself
 *   byVar        Map variable -> node, of every sentence
 *   nodesAt(tok) the variables of the nodes a word of the text belongs to
 *   narrowFirst  nodes that have words, the one with the fewest first (of several nodes on one
 *                word, that one is the word itself)
 */
export function articleView(graphs, go) {
  const byVar = new Map(graphs.filter(Boolean).flatMap((g) => g.nodes.map((n) => [n.var, n])));
  const width = (n) => spanOf(n).hi - spanOf(n).lo;
  const narrowFirst = (list) => list.filter((n) => n && n.concept !== 'name' && spanOf(n)).sort((x, y) => width(x) - width(y));
  // which nodes a word belongs to: "<sentence>:<token>" -> their variables
  const atWord = new Map();
  for (const n of byVar.values()) {
    const p = spanOf(n);
    for (let k = p ? p.lo : 1; p && k <= p.hi; k++) atWord.set(`${p.s}:${k}`, [...(atWord.get(`${p.s}:${k}`) || []), n.var]);
  }
  const el = h('div', { class: 'fx-article' }, (S.desc?.doc?.sents || []).map((s, i) => h('div', { class: `fx-art-row${graphs[i] ? '' : ' new'}`, 'data-s': s.index },
    h('button', { class: 'btn sm link fx-art-num', title: t('fxJump', { n: i + 1 }), text: String(i + 1), onclick: () => go(i) }),
    sentenceLine(s.index, graphs[i]?.tokens || s.tokens, s.text))));
  for (const n of narrowFirst([...byVar.values()])) {
    const p = spanOf(n);
    const tok = el.querySelector(`.fx-art-row .fx-sentence[data-s="${p.s}"] [data-k="${p.hi}"]`);
    if (tok) tok.dataset.vars = tok.dataset.vars ? `${tok.dataset.vars} ${n.var}` : n.var;
  }
  const nodesAt = (tok) => atWord.get(`${tok.closest('.fx-sentence').dataset.s}:${tok.dataset.k}`) || [];
  return { el, byVar, nodesAt, narrowFirst };
}

const VARIABLE = /(?<![\w-])s\d+[a-z]\w*(?![\w-])/g;

/** What a node stands for, in a few words: its words in the text, else its concept. */
export const glossOf = (n) => (wordsOf(n) ? `「${wordsOf(n)}」` : n?.concept ? `(${n.concept})` : '');

/**
 * Every variable of `byVar` written in the text under `root` becomes a place to point at
 * (.var-ref, data-var; its title says its concept and words). With `gloss`, what it stands for is
 * written after it, unless the text already says so there (its concept follows, as where a graph
 * defines the node). `onHover(variables | null)`: the variable the pointer is on.
 */
export function refVars(root, byVar, { gloss = false, onHover = null } = {}) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) if (!walker.currentNode.parentElement.closest('.var-ref, .fx-end, select, input, button')) texts.push(walker.currentNode);
  for (const node of texts) {
    const text = node.nodeValue;
    const parts = [];
    let at = 0;
    for (const m of text.matchAll(VARIABLE)) {
      const n = byVar.get(m[0]);
      if (!n) continue;
      const after = text.slice(m.index + m[0].length);
      const said = /^\s*\/|^「/.test(after);
      parts.push(text.slice(at, m.index), h('span', { class: 'var-ref', 'data-var': n.var, title: `${n.var} / ${n.concept}${wordsOf(n) ? `「${wordsOf(n)}」` : ''}` },
        n.var, gloss && !said && glossOf(n) ? h('span', { class: 'var-gloss', text: glossOf(n) }) : null));
      at = m.index + m[0].length;
    }
    if (parts.length) node.replaceWith(...parts, text.slice(at));
  }
  if (onHover && !root.dataset.varHover) {
    root.dataset.varHover = '1';
    root.addEventListener('mouseover', (e) => { const v = e.target.closest?.('.var-ref')?.dataset.var; if (v) onHover([v]); });
    root.addEventListener('mouseout', (e) => { if (e.target.closest?.('.var-ref')) onHover(null); });
  }
  return root;
}
