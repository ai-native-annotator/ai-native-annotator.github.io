/**
 * Expert mode: the whole document is generated at once (one button), then corrected sentence by
 * sentence.
 *
 *   left    the sentences, each with whether it has a graph and whether it has been looked at;
 *           above them, "Whole document"
 *   middle  one sentence: its tool calls and a person's own (closed: tools.js), its UMR text
 *           (graph, then document-level annotation as the file has them: components/umr-edit.js), its drawing
 *           (closed), its document-level relations written with the words they are about (not
 *           variables), and "next sentence"; or the whole document: its text, and the relations
 *           that reach across sentences (document.js)
 *   right   a chat: say what is wrong, with this sentence or all over the document (user_panel
 *           global_change is given the whole document and which sentence is on screen); each
 *           change proposed says its sentence, is shown in color on that sentence, picked, and
 *           applied (components/change-chat.js: the Adjudicate mode has the same one)
 *
 * Nothing here is about steps: they are made and kept underneath (wave 0 loads each sentence
 * into the sentence and document waves), and the manual mode shows them. Keys: Enter applies the
 * proposal on screen, else goes to the next sentence; Shift+Enter goes back (in the whole document, Enter only applies a proposal).
 */

import { h, clear, toast } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, onRender, render, selectWave, selectItem, sentenceGraph } from '../../state/session.js';
import { generateDocument, regenerateSentence } from '../../state/generate.js';
import { panelKey } from '../../state/panel.js';
import { stop } from '../../state/runner.js';
import { py } from '../../infra/py.js';
import { graphPanel } from '../../components/graph-panel.js';
import { relationsBlock } from '../../components/relations.js';
import { currentChoice, route } from '../../services/models/index.js';
import { openSettings, exportAs } from '../../components/dialogs.js';
import { KEYS, readJson, writeJson } from '../../infra/local.js';
import { t, getLang } from '../../i18n/index.js';
import { freeKey } from '../../state/modes.js';
import { createChat, markedLines } from '../../components/change-chat.js';
import { sentenceLine, light, spanOf, editableUmr, editConcept, editSpan, editAttr, editRole, pickPlace, closeBox } from '../../components/umr-edit.js';
import { ui, docKey, total, hasGraph, remember } from './state.js';
import { toolsBlock } from './tools.js';
import { drawDocument } from './document.js';
import './strings.js';

function reviewed() {
  return new Set(readJson(KEYS.reviewed)[docKey()] || []);
}

function markReviewed(i) {
  const all = readJson(KEYS.reviewed);
  all[docKey()] = [...new Set([...(all[docKey()] || []), i])];
  writeJson(KEYS.reviewed, all);
}

/** Sentence i alone in the middle (from the whole document too). */
async function go(i) {
  if (i < 0 || i >= total()) return;
  const back = ui.view !== 'sentence';
  ui.view = 'sentence';
  if (i !== S.item) await selectItem(i);
  else if (back) render();
}

/** The chat on the right (components/change-chat.js): what is said changes the graphs. */
const chat = createChat({ total, go });

/** The whole document in the middle, or back to the sentence it was left at. */
function showDocument(on) {
  ui.view = on ? 'document' : 'sentence';
  if (S.preview) S.preview = null;
  chat.state.previewed = '';
  render();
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

// ------------------------------------------------------------------ the sentence

function sentenceView(g, i) {
  const pv = S.preview?.key === panelKey(i) ? S.preview : null;
  const shown = pv ? pv.graph : g;
  // the sentence's UMR as the file has it: its graph (with a proposal's changes in color), then its
  // document-level annotation as written, variables and all (the same relations are below, in words)
  const lines = pv ? markedLines(pv.lines) : editableUmr(g);
  // a proposal's changes of the document-level relations are in color too
  const docText = pv?.docLines ? h('span', { class: 'fx-umr-doc fx-doc-preview' }, '\n', markedLines(pv.docLines)) : h('span', { class: 'fx-umr-doc', text: `\n\n${g.document || ''}` });
  const text = h('pre', { class: `block${pv ? ' penman-preview' : ''}` }, lines, docText);
  // what is open stays open from sentence to sentence (the drawing starts closed)
  const fold = (name, summary, body) => remember(h('details', { class: `fx-${name}` }, h('summary', { text: summary }), body), name);
  const byVar = new Map(g.nodes.map((n) => [n.var, n]));
  const hint = h('input', { type: 'text', class: 'fx-hint', placeholder: t('fxRegenHint') });
  hint.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); regenerate(hint.value.trim()); } });
  return [
    toolsBlock(i),
    fold('umr', t('fxUmr'), [pv ? null : h('div', { class: 'note fx-umr-help', text: t('fxUmrHelp') }), text]),
    // a concept, an attribute or a relation's label is changed where it is drawn (not while a proposal is shown on it)
    fold('graph', t('fxGraph'), graphPanel(shown, { onPick: (v) => chat.name(g, v), docRelations: false, help: t('fxGraphHelp'),
      ...(pv ? {} : { onConcept: (v, ev) => editConcept(g, v, ev), onSpan: (v, ev) => editSpan(g, v, ev), onAttr: (a, ev) => editAttr(i, a, ev), onEdge: (e, ev) => editRole(i, e, ev) }) })),
    h('h3', { class: 'fx-h', text: t('fxDoc') }),
    // pointing at a relation marks the words of its ends that are in this sentence
    relationsBlock(g, { edit: true, onHover: (vars) => light((vars || []).map((v) => spanOf(byVar.get(v))).filter(Boolean)) }),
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
      // words nobody chose, of a word the sentence has more than once: a person says which place
      f.var ? h('button', { class: 'btn sm link', title: f.var, text: `「${f.text}」`,
        onclick: (ev) => (f.kind === 'guessed' ? pickPlace(g, f.var, ev) : chat.name(g, f.var)) }) : null,
      f.kind === 'guessed' ? h('span', { class: 'fx-flag-note', text: t('fxGuessedAt', { places: f.note }) })
        : f.note ? h('span', { class: 'fx-flag-note', text: f.note }) : null))));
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
    h('button', { class: 'btn sm fx-whole', 'aria-pressed': String(ui.view === 'document'), title: t('fxWholeTitle'), text: t('fxWholeBtn'),
      onclick: () => showDocument(ui.view !== 'document') }),
    h('ol', { class: 'fx-sentences' }, (S.desc?.doc?.sents || []).map((s, i) => {
      const writing = S.generating && i >= S.generating.from && i <= S.generating.upto && !hasGraph(i);
      return h('li', { 'aria-selected': String(i === S.item && ui.view === 'sentence'), class: seen.has(i) ? 'seen' : hasGraph(i) ? 'made' : 'new', onclick: () => go(i) },
        writing ? h('span', { class: 'spinner sm' }) : h('span', { class: 'fx-dot', text: seen.has(i) ? '✓' : hasGraph(i) ? '●' : '○' }),
        h('span', { class: 'fx-num', text: i + 1 }), h('span', { class: 'fx-text', text: s.text }),
        flagged[i] ? h('span', { class: 'fx-flagged', title: t('fxFlags', { n: flagged[i] }), text: `⚠${flagged[i]}` }) : null);
    })));
}

async function drawMain(el) {
  el.classList.toggle('whole', ui.view === 'document');
  if (ui.view === 'document') { await drawDocument(el, go); return; }
  const i = S.item;
  // the sentence: token by token once its graph is here, so that a node's words can be marked in it
  const sentence = (g) => sentenceLine(S.desc.doc.sents[i]?.index ?? i + 1, g?.tokens, S.desc.doc.sents[i]?.text);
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
      if (S.item !== i || S.mode !== 'expert' || ui.view !== 'sentence') return;
      ui.graph = { key, g, flags: await py('sentence_flags', { i }).catch(() => []) };
    } catch (err) {
      clear(el, head, h('div', { class: 'err', text: err.message }));
      return;
    }
  }
  closeBox();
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
  if (ui.doc !== docKey()) {
    Object.assign(ui, { doc: docKey(), view: 'sentence', graph: null, whole: null, tools: null, asked: [], drawn: '' });
    chat.reset();
  }
  if (el.dataset.view !== 'expert') {
    el.dataset.view = 'expert';
    clear(el, h('nav', { class: 'fx-list' }), h('div', { class: 'fx-main' }), chat.skeleton());
    // the graph's own buttons (fit to width) draw the middle again
    el.querySelector('.fx-main').addEventListener('click', (e) => { if (e.target.closest('.graph-tools')) ui.drawn = ''; }, true);
    ui.drawn = '';
  }
  drawList(el.querySelector('.fx-list'));
  chat.draw(el.querySelector('.fx-chat'));
  // the middle is drawn again only when what it shows changed: an open list or a typed hint stays
  const sig = JSON.stringify([docKey(), ui.view, S.item, S.graphStamp, S.preview?.stamp, S.running > 0, S.generating, hasGraph(S.item), getLang()]);
  if (sig !== ui.drawn || !el.querySelector('.fx-main').childNodes.length) {
    ui.drawn = sig;
    drawMain(el.querySelector('.fx-main'));
  }
  if (ui.view === 'sentence' && hasGraph(S.item)) chat.preview();
}

onRender(draw, { mode: 'expert' });

document.addEventListener('keydown', (e) => {
  if (S.mode !== 'expert' || e.key !== 'Enter' || !freeKey(e) || S.running > 0) return;
  e.preventDefault();
  if (e.shiftKey) { if (ui.view === 'sentence') go(S.item - 1); }
  else if (chat.state.proposal?.picked.some(Boolean)) chat.apply();
  else if (ui.view === 'sentence' && hasGraph(S.item)) next();
});
