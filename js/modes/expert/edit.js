/**
 * Expert mode: a graph changed where it is shown, and its words marked in the text.
 *
 *   sentenceLine      a sentence written token by token, so that a node's words can be marked in it
 *   light, lightWords the words marked (of nodes, or of given places), in whichever sentences are on screen
 *   editableUmr       a graph's penman text with every concept, relation label and attribute value
 *                     clickable; pointing at a concept or a variable marks its words; clicking a
 *                     variable marks every place the node is written (markSame: a re-entrancy and
 *                     the node it names)
 *   editConcept, editSpan, editAttr, editRole   the same changes, from the drawing
 *   pickPlace         which of the places a repeated word is written a node is aligned to: a person
 *                     says (this is also how words nobody chose are confirmed)
 *
 * Every change goes the way the chat's changes go (changeGraph: user_panel global_change applied),
 * so the steps underneath and the document-level relations follow.
 */

import { h, toast, composing } from '../../infra/dom.js';
import { S } from '../../state/session.js';
import { applyPanel } from '../../state/panel.js';
import { t } from '../../i18n/index.js';
import { sentenceOfVar, wordsOf } from '../../components/relations.js';
import { CHANGE } from './state.js';

export { wordsOf };

/** The roles a relation usually has, offered when its label is changed (any other can be typed). */
const ROLES = ['ARG0', 'ARG1', 'ARG2', 'ARG3', 'ARG4', 'ARG5', 'actor', 'undergoer', 'theme', 'experiencer', 'stimulus', 'recipient', 'affectee',
  'causer', 'instrument', 'goal', 'source', 'start', 'companion', 'material', 'mod', 'poss', 'part', 'quant', 'unit', 'name', 'temporal', 'place',
  'manner', 'purpose', 'cause', 'reason', 'condition', 'concession', 'duration', 'frequency', 'extent', 'degree', 'direction', 'path', 'medium',
  'topic', 'example', 'age', 'group', 'other-role', 'quote', 'op1', 'op2', 'op3', 'op4'];

/** The values an attribute usually has, offered when it is changed (any other can be typed). */
const VALUES = {
  aspect: ['habitual', 'generic', 'imperfective', 'state', 'reversible-state', 'irreversible-state', 'inherent-state', 'point-state', 'process',
    'atelic-process', 'perfective', 'activity', 'undirected-activity', 'directed-activity', 'iterative', 'endeavor', 'semelfactive',
    'undirected-endeavor', 'directed-endeavor', 'performance', 'incremental-accomplishment', 'nonincremental-accomplishment',
    'directed-achievement', 'reversible-directed-achievement', 'irreversible-directed-achievement', 'inceptive'],
  polarity: ['-'], 'refer-number': ['singular', 'plural', 'dual'], 'refer-person': ['1st', '2nd', '3rd'], mode: ['imperative', 'interrogative', 'expressive'],
};

const isZh = () => S.desc?.doc?.lang === 'zh';

// ------------------------------------------------------------------ words marked in the text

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

// the node whose box is open: its words stay marked until the box closes
let pinned = null;

/** For the nodes `byVar` (Map variable -> node): a function that marks the words of the variables it is given. */
export const lightVars = (byVar) => (vars) => light((vars || []).map((v) => spanOf(byVar.get(v))).filter(Boolean));

/** The words a node is aligned to, marked (no node, or one aligned to nothing: none). */
export function lightWords(n) {
  const p = spanOf(n);
  light(p ? [p] : []);
}


/**
 * Every mention of a node marked, wherever it is written on screen: where it is defined, where it
 * is named again (a re-entrancy), and the ends of the document-level relations it is in; its words
 * are marked in the text. Asked again for the node that is marked, the marks go. Returns the
 * elements marked (null when they were taken away).
 */
export function markSame(v, node = null) {
  const root = document.getElementById('focus');
  if (!root) return null;
  const was = root.querySelector('.same')?.dataset.var;
  root.querySelectorAll('.same').forEach((x) => x.classList.remove('same'));
  if (!v || was === v) { pinned = null; lightWords(null); return null; }
  const all = [...root.querySelectorAll(`[data-var="${CSS.escape(v)}"]`)];
  all.forEach((x) => x.classList.add('same'));
  pinned = node;
  lightWords(node);
  return all;
}

// ------------------------------------------------------------------ a small box where something was clicked

// the box that is open (one at a time): closing it also undoes what it marked
let closePop = null;

/** The open box, if any, closed (the view is about to be drawn again). */
export function closeBox() {
  closePop?.();
}

/** A box at the pointer; `close` (returned) takes it away. It stays inside the window. */
export function boxAt(ev, children, { cls = '', onClose = null } = {}) {
  closePop?.();
  const pop = h('div', { class: `fx-pop ${cls}`, style: `left:${Math.max(8, ev.clientX - 60)}px;top:${ev.clientY + 10}px` }, children);
  const close = () => {
    if (closePop !== close) return;
    closePop = null;
    pop.remove();
    onClose?.();
  };
  closePop = close;
  document.body.append(pop);
  const r = pop.getBoundingClientRect();
  if (r.right > window.innerWidth - 8) pop.style.left = `${Math.max(8, window.innerWidth - 8 - r.width)}px`;
  if (r.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, ev.clientY - 10 - r.height)}px`;
  return { pop, close };
}

/**
 * A small box where something was clicked, to type its new value: Enter keeps it, Escape leaves it.
 * `note` is shown above the field (what is being changed, and what is not); `always` keeps the
 * value even when it was not retyped (what is shown was only worked out, and is now meant).
 */
function editAt(ev, value, options, save, { empty = false, always = false, note = null, onClose = null } = {}) {
  const input = h('input', { type: 'text', class: 'fx-pop-input', value, list: options ? 'fx-pop-list' : undefined });
  const { close } = boxAt(ev, [note ? h('div', { class: 'fx-pop-note' }, note) : null, input,
    options ? h('datalist', { id: 'fx-pop-list' }, options.map((o) => h('option', { value: o }))) : null], { onClose });
  input.addEventListener('keydown', (e) => {
    if (composing(e)) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    const next = input.value.trim().replace(/^:/, '');
    close();
    if ((next || empty) && (always || next !== value)) save(next);
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
  input.focus();
  input.select();
}

// ------------------------------------------------------------------ the changes

/** A change made by hand goes the way the chat's changes go: applied, and the steps follow. */
export async function changeGraph(i, changes) {
  if (S.running > 0) return;
  try {
    const r = await applyPanel(CHANGE, i, changes);
    const failed = r.applied.find((a) => !a.ok);
    if (failed || r.problems.length) toast(failed ? t('fxCannot', { why: failed.why }) : r.problems.join(t('listSep')), 7000);
  } catch (err) {
    toast(err.message, 7000);
  }
}

/**
 * A node's concept changed, and nothing else: it stays aligned to the words it was shown with. An
 * alignment that was only filled in from the concept (the word is in the sentence) would go with the
 * old concept, so it is written down first.
 */
function renamed(n, concept) {
  // (words kept for it when its sentence's alignment was settled stay with it by themselves: n.settled)
  const span = n.auto && !n.settled && n.align && n.align !== '0-0' ? n.align.split('-').map(Number) : null;
  return [...(span ? [{ op: 'set_span', var: n.var, span }] : []), { op: 'rename_node', var: n.var, concept }];
}

/** A concept changed on the drawing. */
export function editConcept(g, v, ev) {
  const n = g.nodes.find((x) => x.var === v);
  if (n) editAt(ev, n.concept, null, (concept) => changeGraph(g.index - 1, renamed(n, concept)));
}

/** The words a node is aligned to, as "first-last" token numbers (one number for one word; empty: none). */
export function editSpan(g, v, ev) {
  const n = g.nodes.find((x) => x.var === v);
  if (!n) return;
  editAt(ev, n.align && n.align !== '0-0' ? n.align : '', null, (text) => {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(text);
    if (text && !m) { toast(t('fxBadSpan'), 6000); return; }
    changeGraph(g.index - 1, [{ op: 'set_span', var: v, span: m ? [Number(m[1]), Number(m[2] || m[1])] : null }]);
  }, { empty: true, always: Boolean(n.auto) });       // words filled in from the concept are kept once confirmed
}

/** An attribute's value changed; emptied, the attribute goes. */
export function editAttr(i, a, ev) {
  editAt(ev, String(a.value), VALUES[a.role] || null,
    (value) => changeGraph(i, [{ op: 'set_attribute', var: a.var, attribute: a.role, value: value || null }]), { empty: true });
}

export function editRole(i, e, ev) {
  editAt(ev, e.role, ROLES, (role) => changeGraph(i, [
    { op: 'delete_relation', source: e.src, role: e.role, target: e.tgt },
    { op: 'add_relation', source: e.src, role, target: e.tgt }]));
}

/**
 * Which words a node is aligned to, chosen among the places they are written: each place with the
 * words around it, marked in the sentence while the pointer is on it. Choosing one writes it down
 * (set_span), the one it has now included: that is how words nobody chose are confirmed. A node
 * with one place only is asked the same way; one aligned to nothing is given its words as numbers
 * (editSpan).
 */
export function pickPlace(g, v, ev) {
  const n = g.nodes.find((x) => x.var === v);
  if (!n) return;
  const now = spanOf(n);
  const places = n.places?.length ? n.places : now ? [[now.lo, now.hi]] : [];
  if (!places.length) { editSpan(g, v, ev); return; }
  const join = isZh() ? '' : ' ';
  const words = (a, b) => g.tokens.slice(Math.max(0, a), Math.max(0, b)).join(join);
  const box = boxAt(ev, [
    h('div', { class: 'fx-pop-note' },
      h('div', { class: 'fx-pop-where', text: t(places.length > 1 ? 'fxWhichPlace' : 'fxOnePlace', { var: v, concept: n.concept, n: places.length }) }),
      h('div', { text: t('fxWhichHelp') })),
    places.map(([lo, hi]) => {
      const here = now && now.lo === lo && now.hi === hi;
      const b = h('button', { class: `btn sm fx-place${here ? ' now' : ''}`, 'data-span': `${lo}-${hi}` },
        h('span', { class: 'fx-place-k', text: lo === hi ? String(lo) : `${lo}-${hi}` }),
        h('span', { class: 'fx-place-ctx', text: `…${words(lo - 4, lo - 1)}${join}` }), h('b', { text: words(lo - 1, hi) }),
        h('span', { class: 'fx-place-ctx', text: `${join}${words(hi, hi + 3)}…` }),
        here ? h('span', { class: 'badge', text: t('fxPlaceNow') }) : null);
      b.addEventListener('mouseenter', () => light([{ s: g.index, lo, hi }]));
      b.addEventListener('mouseleave', () => lightWords(n));
      b.addEventListener('click', () => { box.close(); changeGraph(g.index - 1, [{ op: 'set_span', var: v, span: [lo, hi] }]); });
      return b;
    }),
  ], { cls: 'fx-pick', onClose: () => { pinned = null; document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', escape, true); lightWords(null); } });
  const outside = (e) => { if (!box.pop.contains(e.target)) box.close(); };
  const escape = (e) => { if (e.key === 'Escape') { e.preventDefault(); box.close(); } };
  // (the click that opened the box is still on its way: listen from the next turn on)
  setTimeout(() => { if (box.pop.isConnected) { document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', escape, true); } });
  pinned = n;
  lightWords(n);
}

// ------------------------------------------------------------------ the UMR text, changed where it is written

/**
 * A concept clicked in the UMR text: the box says which tokens the node is aligned to and which
 * words they are, the words are marked in the sentence, and the concept can be typed again. Only
 * the concept is changed here: the alignment stays as it is. Words nobody chose (they were found
 * from the concept) can be confirmed, or another place chosen, from the box (pickPlace).
 */
function editConceptInText(g, v, ev, span) {
  const n = g.nodes.find((x) => x.var === v);
  if (!n) return;
  const aligned = n.align && n.align !== '0-0';
  const where = aligned ? t(n.auto ? 'fxAlignedAuto' : 'fxAlignedTo', { var: v, span: n.align.replace(/^(\d+)-\1$/, '$1'), words: wordsOf(n) })
    : t('fxAlignedNone', { var: v });
  const confirm = n.auto ? h('button', { class: 'btn sm link fx-confirm-align', text: t(n.places?.length > 1 ? 'fxChoosePlace' : 'fxConfirmAlign') }) : null;
  // (pressing it must not take the field's focus away: the box would close before the click)
  confirm?.addEventListener('mousedown', (e) => e.preventDefault());
  confirm?.addEventListener('click', (e) => pickPlace(g, v, e));
  editAt(ev, n.concept, null, (concept) => changeGraph(g.index - 1, renamed(n, concept)), {
    note: [h('div', { class: 'fx-pop-where', text: where }), h('div', { text: t('fxConceptOnly') }), confirm],
    onClose: () => { pinned = null; span.classList.remove('on'); lightWords(null); },
  });
  pinned = n;
  span.classList.add('on');
  lightWords(n);
}

/**
 * A sentence's graph as its penman text, with what can be changed made clickable: a concept
 * (editConceptInText), a relation's label, an attribute's value. Pointing at a concept or a
 * variable marks its words in the text. The text itself is as the file has it.
 */
export function editableUmr(g) {
  const i = g.index - 1;
  const text = g.penman || '';
  const byVar = new Map(g.nodes.map((n) => [n.var, n]));
  const parts = [];
  const stack = [];             // the variables of the nodes being read, outermost first
  let waiting = null;           // a relation's label whose node comes next: (span, role)
  let at = 0;
  const lit = (span, v) => {
    span.addEventListener('mouseenter', () => lightWords(byVar.get(v)));
    span.addEventListener('mouseleave', () => lightWords(pinned));
    // a variable clicked: every place the node is written is marked (where it is defined, where it is named again)
    if (span.classList.contains('fx-var')) {
      span.addEventListener('click', () => {
        const all = markSame(v, byVar.get(v));
        const defined = all?.find((x) => x.classList.contains('fx-concept'));
        if (defined && defined.closest('pre') === span.closest('pre')) defined.scrollIntoView({ block: 'nearest' });
      });
    }
    return span;
  };
  // "(var / concept", ":role" with the constant or variable after it when there is one, ")"
  const TOKEN = /\(\s*([^\s()/]+)(\s*\/\s*)([^\s()]+)|:([^\s()]+)(\s+)("(?:[^"\\]|\\.)*"|[^\s()]+)?|\)/g;
  for (const m of text.matchAll(TOKEN)) {
    parts.push(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[0] === ')') {
      stack.pop();
      parts.push(')');
    } else if (m[1] !== undefined) {
      const v = m[1];
      if (waiting) {            // the relation that leads here
        const edge = { src: stack[stack.length - 1], role: waiting.role, tgt: v };
        waiting.span.addEventListener('click', (ev) => editRole(i, edge, ev));
        waiting = null;
      }
      stack.push(v);
      const concept = h('span', { class: `fx-concept${byVar.get(v)?.auto ? ' auto' : ''}`, 'data-var': v, text: m[3] });
      concept.addEventListener('click', (ev) => editConceptInText(g, v, ev, concept));
      parts.push('(', lit(h('span', { class: 'fx-var', 'data-var': v, text: v }), v), m[2], lit(concept, v));
    } else {
      const src = stack[stack.length - 1];
      const role = h('span', { class: 'fx-role', text: `:${m[4]}` });
      parts.push(role, m[5]);
      if (m[6] === undefined) {
        waiting = { span: role, role: m[4] };       // its node is written next
      } else if (byVar.has(m[6])) {                 // a node written elsewhere, named again
        const edge = { src, role: m[4], tgt: m[6] };
        role.addEventListener('click', (ev) => editRole(i, edge, ev));
        parts.push(lit(h('span', { class: 'fx-var fx-again', 'data-var': m[6], title: t('fxAgain'), text: m[6] }), m[6]));
      } else {                                      // a constant: an attribute of the node
        const attr = { var: src, role: m[4], value: m[6] };
        const value = h('span', { class: 'fx-value', text: m[6] });
        value.addEventListener('click', (ev) => editAttr(i, attr, ev));
        role.classList.add('fx-attr');
        parts.push(value);
      }
    }
  }
  parts.push(text.slice(at));
  return parts;
}
