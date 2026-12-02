/**
 * Expert mode: the whole document is generated at once (one button), then corrected sentence by
 * sentence.
 *
 *   left    the sentences, each with whether it has a graph and whether it has been looked at
 *   middle  one sentence: its tool calls (closed), its UMR text (graph, then document-level
 *           annotation as the file has them), its drawing (closed), its document-level relations
 *           written with the words they are about (not variables), and "next sentence"
 *   right   a chat: say what is wrong, with this sentence or all over the document (user_panel
 *           global_change is given the whole document and which sentence is on screen); each
 *           change proposed says its sentence, is shown in color on that sentence, picked, and
 *           applied
 *
 * Nothing here is about steps: they are made and kept underneath (wave 0 loads each sentence
 * into the sentence and document waves), and the manual mode shows them. Keys: Enter applies the
 * proposal on screen, else goes to the next sentence; Shift+Enter goes back.
 */

import { h, clear, toast } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, onRender, render, selectWave, selectItem, sentenceGraph } from '../../state/session.js';
import { generateDocument, regenerateSentence } from '../../state/generate.js';
import { runPanel, applyPanel, panelKey } from '../../state/panel.js';
import { stop } from '../../state/runner.js';
import { py } from '../../infra/py.js';
import { graphPanel } from '../../components/graph-panel.js';
import { changeLine } from '../../components/change-line.js';
import { relationsBlock } from '../../components/relations.js';
import { currentChoice, route } from '../../services/models/index.js';
import { openSettings, exportAs } from '../../components/dialogs.js';
import { KEYS, readJson, writeJson } from '../../infra/local.js';
import { t, getLang } from '../../i18n/index.js';
import { freeKey } from '../../state/modes.js';
import './strings.js';

/** The chat's skill (registry user_panel): it is given the whole document, and which sentence is on screen. */
const CHANGE = 'global_change';

const ui = {
  doc: '',                // the document this state is about
  log: [],                // the chat: {who: 'me' | 'ai' | 'note', text, item, proposal}
  proposal: null,         // the one being decided: {name, item, summary, changes, picked, results, tools}
  thinking: false,
  graph: null,            // {key, g, flags}: the shown sentence's graph, and where it is likely to need a look
  counts: null,           // {key, list}: how many such places each sentence has
  previewed: '',          // what the preview on screen was made from
  tools: null,            // {key, calls}: the shown sentence's tool calls, once asked for
  drawn: '',
  open: { umr: true, graph: false },     // which folding parts of the sentence are open
};

const docKey = () => `${S.skillset}|${S.doc}`;
const total = () => S.desc?.doc?.sents?.length || 0;
const hasGraph = (i) => (S.items[i]?.status || 'new') !== 'new';

function reviewed() {
  return new Set(readJson(KEYS.reviewed)[docKey()] || []);
}

function markReviewed(i) {
  const all = readJson(KEYS.reviewed);
  all[docKey()] = [...new Set([...(all[docKey()] || []), i])];
  writeJson(KEYS.reviewed, all);
}

async function go(i) {
  if (i < 0 || i >= total()) return;
  await selectItem(i);
}

async function next() {
  markReviewed(S.item);
  if (S.item + 1 < total()) await go(S.item + 1);
  else { toast(t('fxAllDone'), 5000); render(); }
}

// ------------------------------------------------------------------ generating

async function generate(from) {
  const r = await generateDocument(from);
  if (r?.error) toast(r.error, 8000);
  const first = [...Array(total()).keys()].find((i) => hasGraph(i) && !reviewed().has(i));
  await go(hasGraph(S.item) ? S.item : first ?? 0);
}

async function regenerate(hint) {
  const error = await regenerateSentence(S.item, hint);
  if (error) toast(error, 8000);
}

// ------------------------------------------------------------------ the chat: proposals

/** The sentence (0-based) a change of a whole-document proposal is about. */
function sentenceOf(c) {
  const said = Number(c.sentence);
  if (Number.isInteger(said) && said >= 1) return said - 1;
  const m = /"s(\d+)[A-Za-z]/.exec(JSON.stringify(c));
  return m ? Number(m[1]) - 1 : -1;
}

/** The sentence a change is about: the one it says, else the one that was on screen when it was asked for. */
const whereOf = (p, k) => { const at = sentenceOf(p.changes[k]); return at >= 0 && at < total() ? at : p.item; };
const pickedAt = (p, i) => p.changes.map((_, k) => k).filter((k) => p.picked[k] && whereOf(p, k) === i);

/** The picked changes of the shown sentence, tried on its graph and drawn in color (nothing is changed). */
async function preview() {
  const p = ui.proposal;
  const i = S.item;
  const idx = p ? pickedAt(p, i) : [];
  const made = `${docKey()}|${i}|${S.graphStamp}|${p ? p.id : ''}|${idx.join(',')}`;
  if (made === ui.previewed) return;
  ui.previewed = made;
  if (!idx.length) {
    if (S.preview?.key === panelKey(i)) { S.preview = null; render(); }
    return;
  }
  try {
    const pv = await py('preview_changes', { i, name: p.name, changes: idx.map((k) => p.changes[k]) });
    if (ui.previewed !== made) return;
    pv.applied.forEach((a, n) => p.results.set(idx[n], a));
    S.preview = { key: panelKey(i), lines: pv.lines, graph: pv.graph, docLines: pv.doc_lines || null, n: idx.length, stamp: Date.now() };
  } catch (err) {
    idx.forEach((k) => p.results.set(k, { ok: false, why: err.message }));
    if (S.preview?.key === panelKey(i)) S.preview = null;
  }
  render();
}

async function send(text) {
  const item = S.item;
  if (ui.proposal) discard();
  ui.log.push({ who: 'me', text, item });
  ui.thinking = true;
  render();
  try {
    const r = await runPanel(CHANGE, item, text);
    const changes = Array.isArray(r?.output?.changes) ? r.output.changes : [];
    const p = { id: Date.now(), name: CHANGE, item, summary: r?.output?.summary || '', changes,
      picked: changes.map(() => true), results: new Map(), tools: r?.tool_calls || [] };
    ui.log.push({ who: 'ai', proposal: p });
    ui.proposal = changes.length ? p : null;
  } catch (err) {
    ui.log.push({ who: 'note', text: `${t('error')}: ${err.message}` });
  }
  ui.thinking = false;
  render();
}

function discard() {
  if (!ui.proposal) return;
  ui.proposal.closed = t('fxDiscarded');
  ui.proposal = null;
  if (S.preview) S.preview = null;
  render();
}

async function apply() {
  const p = ui.proposal;
  if (!p || S.running) return;
  const where = [...new Set(p.changes.map((_, k) => (p.picked[k] ? whereOf(p, k) : -1)).filter((i) => i >= 0))].sort((a, b) => a - b);
  let ok = 0;
  let n = 0;
  const problems = [];
  ui.proposal = null;
  for (const i of where) {
    const idx = pickedAt(p, i);
    n += idx.length;
    try {
      const r = await applyPanel(p.name, i, idx.map((k) => p.changes[k]));
      r.applied.forEach((a, m) => p.results.set(idx[m], a));
      ok += r.applied.filter((a) => a.ok).length;
      problems.push(...r.problems);
    } catch (err) {
      idx.forEach((k) => p.results.set(k, { ok: false, why: err.message }));
      problems.push(err.message);
    }
  }
  p.closed = `${t('fxApplied', { ok, n })}${problems.length ? ` ${problems.slice(0, 3).join(t('listSep'))}` : ''}`;
  S.preview = null;
  render();
}

function proposalView(p) {
  const live = p === ui.proposal;
  const n = p.picked.filter(Boolean).length;
  const sentences = new Set(p.changes.map((_, k) => (p.picked[k] ? whereOf(p, k) : -1)).filter((i) => i >= 0)).size;
  return h('div', { class: 'fx-proposal' },
    h('div', { text: p.summary || (p.changes.length ? '' : t('fxNoChanges')) }),
    p.changes.length ? h('div', { class: 'change-list' }, p.changes.map((c, k) => {
      const at = whereOf(p, k);
      const res = p.results.get(k);
      const box = h('input', { type: 'checkbox', checked: p.picked[k], disabled: !live });
      box.addEventListener('change', () => { p.picked[k] = box.checked; ui.previewed = ''; render(); });
      // a change of a whole-document proposal is looked at in its own sentence
      const jump = at >= 0
        ? h('button', { class: `btn sm link fx-jump${at === S.item ? ' here' : ''}`, title: t('fxJump', { n: at + 1 }), text: t('fxOtherSent', { n: at + 1 }), onclick: () => go(at) }) : null;
      return h('div', { class: `change-item${res && !res.ok ? ' failed' : ''}${at === S.item ? ' here' : ''}` },
        h('label', {}, box, jump, h('span', { class: 'change-op', text: changeLine(c) })),
        c.reason ? h('div', { class: 'note', text: c.reason }) : null,
        res && !res.ok ? h('div', { class: 'err', text: t('fxCannot', { why: res.why }) }) : null);
    })) : null,
    p.tools.length ? h('details', {}, h('summary', { class: 'note', text: t('fxTools', { n: p.tools.length }) }),
      p.tools.map((c) => h('div', { class: 'note mono', text: `${c.tool}(${JSON.stringify(c.args)})` }))) : null,
    live ? h('div', { class: 'row' },
      h('button', { class: 'btn primary fx-apply', disabled: !n || S.running > 0,
        text: sentences > 1 ? t('fxApplyDoc', { n, k: sentences }) : t('fxApply', { n }), onclick: apply }, h('kbd', { text: 'Enter' })),
      h('button', { class: 'btn fx-discard', text: t('fxDiscard'), onclick: discard })) : null,
    p.closed ? h('div', { class: 'note fx-closed', text: p.closed }) : null);
}

function drawChat(el) {
  const log = el.querySelector('.fx-log');
  const tag = (e) => t('fxAsked', { n: e.item + 1 });
  clear(log, ui.log.map((e) => (e.who === 'me' ? h('div', { class: 'fx-turn me' }, h('span', { class: 'fx-tag', text: tag(e) }), h('div', { text: e.text }))
    : e.who === 'ai' ? h('div', { class: 'fx-turn ai' }, proposalView(e.proposal))
      : h('div', { class: 'fx-turn note err', text: e.text }))),
  ui.thinking ? h('div', { class: 'loading' }, h('span', { class: 'spinner' }), t('fxThinking')) : null);
  log.scrollTop = log.scrollHeight;
  const area = el.querySelector('textarea');
  area.placeholder = t('fxSay');
  area.disabled = ui.thinking;
}

function chatSkeleton() {
  const area = h('textarea', { rows: 3, class: 'fx-say' });
  area.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229 || e.key !== 'Enter' || e.shiftKey) return;
    e.preventDefault();
    const text = area.value.trim();
    if (!text || ui.thinking || S.running > 0) return;
    area.value = '';
    send(text);
  });
  return h('aside', { class: 'fx-chat' },
    h('div', { class: 'fx-chat-head' }, h('strong', { text: t('fxChat') }), h('span', { class: 'note', text: t('fxChatHelp') })),
    h('div', { class: 'fx-log' }), area);
}

// ------------------------------------------------------------------ the sentence

/** The sentence's tool calls, closed; a call's answer is fetched when it is opened. */
function toolsBlock(i) {
  const list = h('div', { class: 'fx-tools-list' });
  const details = h('details', { class: 'fx-tools' }, h('summary', { text: t('fxTools', { n: ui.tools?.key === `${docKey()}|${i}|${S.graphStamp}` ? ui.tools.calls.length : '…' }) }), list);
  details.addEventListener('toggle', async () => {
    if (!details.open || list.childNodes.length) return;
    const key = `${docKey()}|${i}|${S.graphStamp}`;
    if (ui.tools?.key !== key) ui.tools = { key, calls: await py('sentence_tools', { i }).catch(() => []) };
    details.querySelector('summary').textContent = t('fxTools', { n: ui.tools.calls.length });
    clear(list, ui.tools.calls.length ? ui.tools.calls.map((c) => {
      const out = h('pre', { class: 'block' });
      const one = h('details', {}, h('summary', { class: 'mono' }, `${c.skill} · ${c.tool}(${JSON.stringify(c.args)})`,
        c.simulated ? h('span', { class: 'badge', text: t('fxSimulated') }) : null), out);
      one.addEventListener('toggle', async () => {
        if (one.open && !out.textContent) out.textContent = String(await py('tool_result', { i, nid: c.step, k: c.k }).catch((e) => e.message)).slice(0, 20000);
      });
      return one;
    }) : h('div', { class: 'note', text: t('fxToolsNone') }));
  });
  return details;
}

/** The roles a relation usually has, offered when its label is changed (any other can be typed). */
const ROLES = ['ARG0', 'ARG1', 'ARG2', 'ARG3', 'ARG4', 'ARG5', 'actor', 'undergoer', 'theme', 'experiencer', 'stimulus', 'recipient', 'affectee',
  'causer', 'instrument', 'goal', 'source', 'start', 'companion', 'material', 'mod', 'poss', 'part', 'quant', 'unit', 'name', 'temporal', 'place',
  'manner', 'purpose', 'cause', 'reason', 'condition', 'concession', 'duration', 'frequency', 'extent', 'degree', 'direction', 'path', 'medium',
  'topic', 'example', 'age', 'group', 'other-role', 'quote', 'op1', 'op2', 'op3', 'op4'];

// the box that is open (one at a time): closing it also undoes what it lit in the sentence
let closePop = null;

/**
 * A small box where something was clicked, to type its new value: Enter keeps it, Escape leaves it.
 * `note` is shown above the field (what is being changed, and what is not); `always` keeps the
 * value even when it was not retyped (what is shown was only worked out, and is now meant).
 */
function editAt(ev, value, options, save, { empty = false, always = false, note = null, onClose = null } = {}) {
  closePop?.();
  const input = h('input', { type: 'text', class: 'fx-pop-input', value, list: options ? 'fx-pop-list' : undefined });
  const pop = h('div', { class: 'fx-pop', style: `left:${Math.max(8, ev.clientX - 60)}px;top:${ev.clientY + 10}px` },
    note ? h('div', { class: 'fx-pop-note' }, note) : null, input,
    options ? h('datalist', { id: 'fx-pop-list' }, options.map((o) => h('option', { value: o }))) : null);
  const close = () => {
    if (closePop !== close) return;
    closePop = null;
    pop.remove();
    onClose?.();
  };
  closePop = close;
  input.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    e.stopPropagation();
    const next = input.value.trim().replace(/^:/, '');
    close();
    if ((next || empty) && (always || next !== value)) save(next);
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
  document.body.append(pop);
  input.focus();
  input.select();
}

/** A change made by hand on the drawing goes the way the chat's changes go: applied, and the steps follow. */
async function changeGraph(i, changes) {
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

function editConcept(g, i, v, ev) {
  const n = g.nodes.find((x) => x.var === v);
  if (n) editAt(ev, n.concept, null, (concept) => changeGraph(i, renamed(n, concept)));
}

// ------------------------------------------------------------------ the UMR text, changed where it is written

/** A node's words as they are written (Chinese without spaces between its characters). */
const wordsOf = (n) => (S.desc?.doc?.lang === 'zh' ? String(n?.words || '').replace(/ /g, '') : String(n?.words || ''));

// the node whose box is open: its words stay lit in the sentence until the box closes
let pinned = null;

/** The words a node is aligned to, lit in the sentence above the text (no node, or one aligned to nothing: none). */
function lightWords(n) {
  const line = document.querySelector('#focus .fx-sentence');
  if (!line) return;
  line.querySelectorAll('.fx-tok.on').forEach((x) => x.classList.remove('on'));
  if (!n?.align || n.align === '0-0') return;
  const [lo, hi] = n.align.split('-').map(Number);
  for (let k = lo; k <= hi; k++) line.querySelector(`[data-k="${k}"]`)?.classList.add('on');
}

/**
 * A concept clicked in the UMR text: the box says which tokens the node is aligned to and which
 * words they are, the words are lit in the sentence, and the concept can be typed again. Only the
 * concept is changed here: the alignment stays as it is (it is changed on the drawing).
 */
function editConceptInText(g, i, v, ev, span) {
  const n = g.nodes.find((x) => x.var === v);
  if (!n) return;
  const aligned = n.align && n.align !== '0-0';
  const where = aligned ? t(n.auto ? 'fxAlignedAuto' : 'fxAlignedTo', { var: v, span: n.align.replace(/^(\d+)-\1$/, '$1'), words: wordsOf(n) })
    : t('fxAlignedNone', { var: v });
  editAt(ev, n.concept, null, (concept) => changeGraph(i, renamed(n, concept)), {
    note: [h('div', { class: 'fx-pop-where', text: where }), h('div', { text: t('fxConceptOnly') })],
    onClose: () => { pinned = null; span.classList.remove('on'); lightWords(null); },
  });
  pinned = n;
  span.classList.add('on');
  lightWords(n);
}

/**
 * The sentence's graph as its penman text, with what can be changed made clickable: a concept
 * (editConceptInText), a relation's label, an attribute's value. The text itself is as the file
 * has it; a change goes the way a change on the drawing goes (changeGraph), so the steps and the
 * document-level relations follow.
 */
function editableUmr(g, i) {
  const text = g.penman || '';
  const byVar = new Map(g.nodes.map((n) => [n.var, n]));
  const parts = [];
  const stack = [];             // the variables of the nodes being read, outermost first
  let waiting = null;           // a relation's label whose node comes next: (span, role)
  let at = 0;
  const lit = (span, v) => {
    span.addEventListener('mouseenter', () => lightWords(byVar.get(v)));
    span.addEventListener('mouseleave', () => lightWords(pinned));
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
      const concept = h('span', { class: 'fx-concept', 'data-var': v, text: m[3] });
      concept.addEventListener('click', (ev) => editConceptInText(g, i, v, ev, concept));
      parts.push('(', lit(h('span', { class: 'fx-var', text: v }), v), m[2], lit(concept, v));
    } else {
      const src = stack[stack.length - 1];
      const role = h('span', { class: 'fx-role', text: `:${m[4]}` });
      parts.push(role, m[5]);
      if (m[6] === undefined) {
        waiting = { span: role, role: m[4] };       // its node is written next
      } else if (byVar.has(m[6])) {                 // a node written elsewhere, named again
        const edge = { src, role: m[4], tgt: m[6] };
        role.addEventListener('click', (ev) => editRole(i, edge, ev));
        parts.push(lit(h('span', { class: 'fx-var', text: m[6] }), m[6]));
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

/** The values an attribute usually has, offered when it is changed (any other can be typed). */
const VALUES = {
  aspect: ['habitual', 'generic', 'imperfective', 'state', 'reversible-state', 'irreversible-state', 'inherent-state', 'point-state', 'process',
    'atelic-process', 'perfective', 'activity', 'undirected-activity', 'directed-activity', 'iterative', 'endeavor', 'semelfactive',
    'undirected-endeavor', 'directed-endeavor', 'performance', 'incremental-accomplishment', 'nonincremental-accomplishment',
    'directed-achievement', 'reversible-directed-achievement', 'irreversible-directed-achievement', 'inceptive'],
  polarity: ['-'], 'refer-number': ['singular', 'plural', 'dual'], 'refer-person': ['1st', '2nd', '3rd'], mode: ['imperative', 'interrogative', 'expressive'],
};

/** The words a node is aligned to, as "first-last" token numbers (one number for one word; empty: none). */
function editSpan(g, i, v, ev) {
  const n = g.nodes.find((x) => x.var === v);
  if (!n) return;
  editAt(ev, n.align && n.align !== '0-0' ? n.align : '', null, (text) => {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(text);
    if (text && !m) { toast(t('fxBadSpan'), 6000); return; }
    changeGraph(i, [{ op: 'set_span', var: v, span: m ? [Number(m[1]), Number(m[2] || m[1])] : null }]);
  }, { empty: true, always: Boolean(n.auto) });       // words filled in from the concept are kept once confirmed
}

/** An attribute's value changed; emptied, the attribute goes. */
function editAttr(i, a, ev) {
  editAt(ev, String(a.value), VALUES[a.role] || null,
    (value) => changeGraph(i, [{ op: 'set_attribute', var: a.var, attribute: a.role, value: value || null }]), { empty: true });
}

function editRole(i, e, ev) {
  editAt(ev, e.role, ROLES, (role) => changeGraph(i, [
    { op: 'delete_relation', source: e.src, role: e.role, target: e.tgt },
    { op: 'add_relation', source: e.src, role, target: e.tgt }]));
}

/** Clicking a node of the graph names it in the chat box. */
function nameInChat(g, v) {
  const n = g.nodes.find((x) => x.var === v);
  const area = document.querySelector('#focus .fx-say');
  if (!n || !area) return;
  area.value += `${area.value && !/\s$/.test(area.value) ? ' ' : ''}${v}（${n.words || n.concept}）`;
  area.focus();
}

function sentenceView(g, i) {
  const pv = S.preview?.key === panelKey(i) ? S.preview : null;
  const shown = pv ? pv.graph : g;
  // the sentence's UMR as the file has it: its graph (with a proposal's changes in color), then its
  // document-level annotation as written, variables and all (the same relations are below, in words)
  const marked = (list) => list.map((ln) => h('span', { style: 'display:block' }, ln.map((x) => (x.m ? h('span', { class: `mk-${x.m}`, text: x.t }) : x.t))));
  const lines = pv ? marked(pv.lines) : editableUmr(g, i);
  // a proposal's changes of the document-level relations are in color too
  const docText = pv?.docLines ? h('span', { class: 'fx-umr-doc fx-doc-preview' }, '\n', marked(pv.docLines)) : h('span', { class: 'fx-umr-doc', text: `\n\n${g.document || ''}` });
  const text = h('pre', { class: `block${pv ? ' penman-preview' : ''}` }, lines, docText);
  // what is open stays open from sentence to sentence (the drawing starts closed)
  const fold = (name, summary, body) => {
    const d = h('details', { class: `fx-${name}`, open: ui.open[name] }, h('summary', { text: summary }), body);
    d.addEventListener('toggle', () => { ui.open[name] = d.open; });
    return d;
  };
  const hint = h('input', { type: 'text', class: 'fx-hint', placeholder: t('fxRegenHint') });
  hint.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); regenerate(hint.value.trim()); } });
  return [
    toolsBlock(i),
    fold('umr', t('fxUmr'), [pv ? null : h('div', { class: 'note fx-umr-help', text: t('fxUmrHelp') }), text]),
    // a concept, an attribute or a relation's label is changed where it is drawn (not while a proposal is shown on it)
    fold('graph', t('fxGraph'), graphPanel(shown, { onPick: (v) => nameInChat(g, v), docRelations: false, help: t('fxGraphHelp'),
      ...(pv ? {} : { onConcept: (v, ev) => editConcept(g, i, v, ev), onSpan: (v, ev) => editSpan(g, i, v, ev), onAttr: (a, ev) => editAttr(i, a, ev), onEdge: (e, ev) => editRole(i, e, ev) }) })),
    h('h3', { class: 'fx-h', text: t('fxDoc') }),
    relationsBlock(g, { edit: true }),
    h('div', { class: 'fx-actions' },
      h('button', { class: 'btn fx-regen', disabled: S.running > 0, text: t('fxRegen'), onclick: () => regenerate(hint.value.trim()) }), hint,
      h('span', { class: 'grow' }),
      h('button', { class: 'btn fx-prev', disabled: i === 0, text: t('fxPrev'), onclick: () => go(i - 1) }),
      h('button', { class: 'btn primary fx-next', disabled: S.running > 0, text: t('fxNext'), onclick: next }, h('kbd', { text: 'Enter' }))),
  ];
}

function emptyView(i) {
  const model = currentChoice('generate');
  const reach = model && route(model.id);
  const busy = S.running > 0;
  const none = !S.items.some((it) => it.status !== 'new');
  return h('div', { class: `fx-empty${none ? ' fx-start' : ''}` },
    h('div', { class: 'note', text: none ? t('fxStartHelp', { n: total(), model: model?.label || '' }) : t('fxNoGraph') }),
    reach ? h('div', { class: 'row' },
      h('button', { class: 'btn primary fx-generate', disabled: busy, text: t(none ? 'fxGenerateAll' : 'fxGenerateFrom'), onclick: () => generate(none ? 0 : i) }),
      !none ? h('button', { class: 'btn', disabled: busy, text: t('fxGenerateOne'), onclick: () => regenerate('') }) : null)
      : h('div', { class: 'row' }, h('span', { class: 'warn', text: t('fxNeedKey', { model: model?.label || '' }) }),
        h('button', { class: 'btn', text: t('fxOpenSettings'), onclick: openSettings })));
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/**
 * How far the generation is, redrawn every second: a bar (the sentences done, and the answer
 * being written by the time it usually takes), the time so far, and about how long is left.
 */
function progressState() {
  const g = S.generating;
  const now = Date.now();
  const n = g.upto - g.from + 1;
  const spent = (now - g.since) / 1000;
  const expected = Math.max(1, n * g.rate);
  // the answer being written fills its share of the bar as its usual time passes, never quite to the end
  const part = Math.min(0.95, spent / expected);
  const left = Math.max(0, expected - spent) + (g.count - g.done - n) * g.rate;
  return { fraction: (g.done + n * part) / g.count, elapsed: (now - g.started) / 1000, left, late: spent > expected };
}

function progressText(p) {
  const g = S.generating;
  const about = p.left >= 90 ? t('fxLeftMin', { n: Math.round(p.left / 60) }) : t('fxLeftSec', { n: Math.max(5, Math.round(p.left / 5) * 5) });
  return [t('fxGenerating', { a: g.from + 1, b: g.upto + 1, n: g.total }),
    t('fxDoneOf', { done: g.done, n: g.count }), t('fxElapsed', { t: clock(p.elapsed) }),
    p.late && p.left < 1 ? t('fxAlmost') : about,
    g.tools ? t('fxLooked', { n: g.tools }) : ''].filter(Boolean).join(' · ');
}

function progressBanner() {
  const p = progressState();
  return h('div', { class: 'card fx-banner' },
    h('div', { class: 'fx-banner-row' }, h('span', { class: 'spinner' }), h('span', { class: 'fx-banner-text', text: progressText(p) }),
      h('span', { class: 'grow' }), h('button', { class: 'btn sm danger', text: t('stop'), onclick: stop })),
    h('div', { class: 'fx-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(p.fraction * 100) },
      h('div', { class: 'fx-bar-fill', style: `width:${(p.fraction * 100).toFixed(1)}%` })),
    h('div', { class: 'note', text: t('fxWhileWaiting') }));
}

setInterval(() => {
  const el = S.generating && S.mode === 'expert' ? document.querySelector('#focus .fx-banner') : null;
  if (!el) return;
  const p = progressState();
  el.querySelector('.fx-banner-text').textContent = progressText(p);
  el.querySelector('.fx-bar-fill').style.width = `${(p.fraction * 100).toFixed(1)}%`;
  el.querySelector('.fx-bar').setAttribute('aria-valuenow', String(Math.round(p.fraction * 100)));
}, 1000);

/** The places of a sentence that are likely to need a look: what the model doubted, and what the checks found. */
function flagsBlock(flags, g) {
  if (!flags?.length) return null;
  return h('div', { class: 'fx-flags' },
    h('div', { class: 'fx-flags-head', text: t('fxFlags', { n: flags.length }) }),
    h('ul', {}, flags.map((f) => h('li', { class: `fx-flag ${f.kind}` },
      h('span', { class: 'fx-flag-kind', text: t(`fxFlag.${f.kind}`) }),
      f.var ? h('button', { class: 'btn sm link', title: f.var, text: `「${f.text}」`, onclick: () => nameInChat(g, f.var) }) : null,
      f.note ? h('span', { class: 'fx-flag-note', text: f.note }) : null))));
}

/** How many such places each sentence has, for the list (asked again when the results change). */
async function countFlags() {
  const key = `${docKey()}|${S.graphStamp}`;
  if (ui.counts?.key === key || S.running > 0) return;
  ui.counts = { key, list: ui.counts?.list || [] };
  const list = await py('flag_counts').catch(() => null);
  if (!list || ui.counts.key !== key) return;
  ui.counts.list = list;
  const el = document.querySelector('#focus .fx-list');
  if (el && S.mode === 'expert') drawList(el);
}

function drawList(el) {
  const flagged = ui.counts?.list || [];
  const seen = reviewed();
  clear(el,
    h('div', { class: 'fx-progress' }, h('span', { text: t('fxProgress', { done: seen.size, n: total() }) }),
      h('button', { class: 'btn sm fx-export', text: t('fxExport'), onclick: () => exportAs('umr').catch((err) => toast(err.message)) })),
    h('ol', { class: 'fx-sentences' }, (S.desc?.doc?.sents || []).map((s, i) => {
      const writing = S.generating && i >= S.generating.from && i <= S.generating.upto && !hasGraph(i);
      return h('li', { 'aria-selected': String(i === S.item), class: seen.has(i) ? 'seen' : hasGraph(i) ? 'made' : 'new', onclick: () => go(i) },
        writing ? h('span', { class: 'spinner sm' }) : h('span', { class: 'fx-dot', text: seen.has(i) ? '✓' : hasGraph(i) ? '●' : '○' }),
        h('span', { class: 'fx-num', text: i + 1 }), h('span', { class: 'fx-text', text: s.text }),
        flagged[i] ? h('span', { class: 'fx-flagged', title: t('fxFlags', { n: flagged[i] }), text: `⚠${flagged[i]}` }) : null);
    })));
}

async function drawMain(el) {
  const i = S.item;
  // the sentence: token by token once its graph is here, so that a node's words can be lit in it
  const sentence = (g) => (g?.tokens?.length
    ? h('div', { class: 'fx-sentence' }, g.tokens.flatMap((w, k) => [k && S.desc.doc.lang !== 'zh' ? ' ' : null, h('span', { class: 'fx-tok', 'data-k': k + 1, text: w })]))
    : h('div', { class: 'fx-sentence', text: S.desc.doc.sents[i]?.text || '' }));
  const top = (g) => [
    S.generating ? progressBanner() : null,
    h('div', { class: 'fx-title' }, h('strong', { text: t('fxSentence', { n: i + 1 }) }), h('span', { class: 'note', text: `/ ${total()}` })),
    sentence(g),
  ];
  const head = top(null);
  if (!hasGraph(i)) { clear(el, head, S.generating ? null : emptyView(i)); return; }
  const key = `${docKey()}|${i}|${S.graphStamp}`;
  if (ui.graph?.key !== key) {
    if (!el.querySelector('.graph-panel')) clear(el, head, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), '…'));
    try {
      const g = await sentenceGraph(i);
      if (S.item !== i || S.mode !== 'expert') return;
      ui.graph = { key, g, flags: await py('sentence_flags', { i }).catch(() => []) };
    } catch (err) {
      clear(el, head, h('div', { class: 'err', text: err.message }));
      return;
    }
  }
  closePop?.();
  clear(el, top(ui.graph.g), flagsBlock(ui.graph.flags, ui.graph.g), sentenceView(ui.graph.g, i));
  countFlags();
}

function draw() {
  const el = document.getElementById('focus');
  if (S.mode !== 'expert' || !S.desc) return;
  if (S.wave !== SENTENCE_WAVE) {          // the sentences are the sentence wave's items
    if (!ui.switching) { ui.switching = true; selectWave(SENTENCE_WAVE).finally(() => { ui.switching = false; }); }
    return;
  }
  if (ui.doc !== docKey()) Object.assign(ui, { doc: docKey(), log: [], proposal: null, graph: null, tools: null, previewed: '', drawn: '' });
  if (el.dataset.view !== 'expert') {
    el.dataset.view = 'expert';
    clear(el, h('nav', { class: 'fx-list' }), h('div', { class: 'fx-main' }), chatSkeleton());
    // the graph's own buttons (fit to width) draw the middle again
    el.querySelector('.fx-main').addEventListener('click', (e) => { if (e.target.closest('.graph-tools')) ui.drawn = ''; }, true);
    ui.drawn = '';
  }
  drawList(el.querySelector('.fx-list'));
  drawChat(el.querySelector('.fx-chat'));
  // the middle is drawn again only when what it shows changed: an open list or a typed hint stays
  const sig = JSON.stringify([docKey(), S.item, S.graphStamp, S.preview?.stamp, S.running > 0, S.generating, hasGraph(S.item), getLang()]);
  if (sig !== ui.drawn || !el.querySelector('.fx-main').childNodes.length) {
    ui.drawn = sig;
    drawMain(el.querySelector('.fx-main'));
  }
  if (hasGraph(S.item)) preview();
}

onRender(draw, { mode: 'expert' });

document.addEventListener('keydown', (e) => {
  if (S.mode !== 'expert' || e.key !== 'Enter' || !freeKey(e) || S.running > 0) return;
  e.preventDefault();
  if (e.shiftKey) go(S.item - 1);
  else if (ui.proposal?.picked.some(Boolean)) apply();
  else if (hasGraph(S.item)) next();
});
