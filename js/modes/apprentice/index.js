/**
 * Apprentice mode: one step at a time, each explained, wave after wave.
 *
 * Nothing is generated ahead. The sentence wave is done first (each sentence cut into pieces, each
 * piece given its fragment of the graph), then the document wave (modal, temporal, coreference).
 *
 *   left    the sentence's graph as it stands, as a drawing or as UMR text; what the step on the
 *           right wrote is marked, and a click on a node (a box of the drawing, a variable of the
 *           text) shows the step that wrote it
 *   right   how the sentence is cut: every piece under the piece it was cut from, with its kind
 *           and what was written for it; and the step picked there (the one waiting to be checked,
 *           unless another is clicked): its piece, what it decides, what the skill says, what it
 *           looked up, what it answered, and the pieces it hands on
 *
 * Any step can be looked at, corrected by hand or done again with a hint, a finished sentence's
 * (or a loaded file's) too; the step waiting to be checked is confirmed before the next one runs.
 *
 * It drives the same actions as the manual mode (run the next step, confirm, write an output,
 * re-run with a hint) on the same steps. Keys: Enter does the main button; Tab opens the hint.
 */

import { h, clear, toast } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, onRender, render, selectWave, selectItem, selectNode, sentenceGraph, saveOutput } from '../../state/session.js';
import { runNext, runNode, confirmAndNext } from '../../state/runner.js';
import { py } from '../../infra/py.js';
import { graphPanel } from '../../components/graph-panel.js';
import { relationsBlock } from '../../components/relations.js';
import { outputPenman } from '../../components/penman-view.js';
import { renderMarkdown } from '../../components/md.js';
import { jsonText } from '../../infra/diff.js';
import { exportAs } from '../../components/dialogs.js';
import { t, getLang } from '../../i18n/index.js';
import { freeKey } from '../../state/modes.js';
import './strings.js';

const DOCUMENT_WAVE = 'document';

const ui = { editing: false, hinting: false, node: '', drawn: '', graph: null, switching: false, skillText: new Map(), follow: '', view: 'drawing' };

const sents = () => S.desc?.doc?.sents || [];
const waiting = () => {
  const id = S.episode?.awaiting?.[0];
  return id ? S.episode.nodes.find((n) => n.id === id) || null : null;
};
const hasPending = () => !S.episode?.started || S.episode.nodes.some((n) => n.status === 'pending');
const itemDone = () => S.episode?.started && !S.episode.error && !waiting() && !hasPending();

async function goSentence(i) {
  if (i >= 0 && i < sents().length) await selectItem(i);
}

async function toWave(name, i = 0) {
  await selectWave(name);
  await selectItem(i);
}

const TYPER = 'sent_type';
const stepsOf = (id) => (S.episode?.nodes || []).filter((n) => n.parent === id);
/** The step that writes a piece: the step of its kind under its sent_type step, when there is one. */
const writer = (n) => (n.skill === TYPER ? stepsOf(n.id).find((k) => k.skill !== TYPER) || n : n);

/**
 * How the sentence is cut: [{step, type, depth}], a piece under the piece it was cut from. A piece
 * is two steps underneath (sent_type decides its kind, the step of that kind writes it); here
 * it is one line, `step` the one that writes it and `type` its sent_type step.
 */
function outline() {
  const out = [];
  const add = (n, depth) => {
    const step = writer(n);
    out.push({ step, type: step === n ? null : n, depth });
    stepsOf(step.id).forEach((k) => add(k, depth + 1));
  };
  (S.episode?.nodes || []).filter((n) => n.parent === null || n.parent === undefined).forEach((n) => add(n, 0));
  return out;
}

/** What the main button does now (Enter does the same). */
function primary() {
  if (S.running > 0) return null;
  const first = waiting();
  if (ui.editing || ui.hinting) return null;
  if (first && S.node !== first.id) return { text: t('apToWaiting'), run: () => selectNode(first.id) };
  if (first) return first.status === 'ok' ? { text: t('apRight'), run: () => confirmAndNext(first.id) } : null;
  if (S.episode?.error) return null;
  if (hasPending()) return { text: t(S.episode?.started ? 'apRunNext' : 'apStart'), run: () => runNext() };
  if (S.item + 1 < sents().length) return { text: t('apNextSentence'), run: () => goSentence(S.item + 1) };
  if (S.wave === SENTENCE_WAVE) return { text: t('apToDocument'), run: () => toWave(DOCUMENT_WAVE) };
  return { text: t('apExport'), run: () => exportAs('umr').catch((err) => toast(err.message)) };
}

// ------------------------------------------------------------------ one step

/** The sentence, with the step's piece marked. */
function pieceView(d) {
  const tokens = sents()[S.item]?.tokens || [];
  const span = Array.isArray(d?.input?.span) ? d.input.span : null;
  return h('div', { class: 'ap-sentence' }, tokens.map((w, k) => h('span', { class: `tok${span && k + 1 >= span[0] && k + 1 <= span[1] ? ' on' : ''}` }, w)));
}

function askedView(d) {
  const rounds = d.rounds || [];
  if (!rounds.length) return null;
  const line = (id, a) => {
    if (!a) return `${id}: …`;
    if (a.choice !== undefined) {
      const top = Object.entries(a.probabilities || {}).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([o, p]) => `${o} ${Math.round(p * 100)}%`);
      return `${id}: ${a.choice}${top.length ? `（${top.join(' · ')}）` : ''}`;
    }
    return 'noul' in a ? `${id}: ${Math.round(a.noul * 100)}%` : `${id}: ${JSON.stringify(a)}`;
  };
  return h('details', { class: 'ap-more' }, h('summary', { text: t('apAsked') }),
    rounds.map((r) => h('div', { class: 'note mono' }, Object.keys(r.questions || {}).map((id) => h('div', { text: line(id, r.answers?.[id]) })))));
}

function lookedView(d) {
  const calls = d.tool_calls || [];
  if (!calls.length) return null;
  return h('details', { class: 'ap-more' }, h('summary', { text: t('apLooked', { n: calls.length }) }),
    calls.map((c) => h('details', {}, h('summary', { class: 'mono', text: `${c.tool}(${JSON.stringify(c.args)})` }),
      h('div', { class: 'md-view' }, renderMarkdown(String(c.result).slice(0, 20000), { lines: true })))));
}

/** The skill's own text (its skill.md, or what its rule says it does), fetched when asked for. */
function skillView(d) {
  const box = h('div', { class: 'md-view' });
  const details = h('details', { class: 'ap-more' }, h('summary', { text: t('apSkillText') }), box);
  details.addEventListener('toggle', async () => {
    if (!details.open || box.childNodes.length) return;
    const path = (d.files || []).find((f) => f.endsWith('skill.md')) || (d.files || [])[0];
    if (!path) return;
    if (!ui.skillText.has(path)) ui.skillText.set(path, await py('read_file', { path }).catch((e) => e.message));
    clear(box, path.endsWith('.md') ? renderMarkdown(ui.skillText.get(path)) : h('pre', { class: 'block', text: ui.skillText.get(path) }));
  });
  return details;
}

/** A piece's kind as the outline and the lists name it: what sent_type said, else the step's skill. */
const kindOf = (step, type) => { const ty = type || (step.skill === TYPER ? step : null); return ty?.status === 'ok' && ty.summary ? ty.summary : step.skill; };
const mark = (n) => (n.status === 'error' ? '!' : n.status !== 'ok' ? '○' : n.confirmed ? '✓' : '●');

function handsOn(d) {
  const kids = stepsOf(d.id);
  if (d.status !== 'ok' || d.skill === TYPER) return null;
  return h('div', { class: 'ap-hands' }, h('div', { class: 'ap-label', text: t('apHands') }),
    kids.length ? h('ul', {}, kids.map((k) => h('li', { class: 'ap-go', onclick: () => selectNode(writer(k).id) },
      h('span', { class: 'sk', text: kindOf(writer(k), writer(k) === k ? null : k) }), k.edge ? h('span', { class: 'edge', text: ` ${k.edge}` }) : null,
      k.text ? ` “${k.text}”` : ''))) : h('div', { class: 'note', text: t('apHandsNone') }));
}

/** Where a step stands: the piece it was cut from, and the other step of its piece (sent_type and the step of its kind). */
function placeView(d) {
  const nodes = S.episode?.nodes || [];
  const me = nodes.find((n) => n.id === d.id);
  const up = me && nodes.find((n) => n.id === me.parent);
  if (!me) return null;
  const type = up?.skill === TYPER && me.skill !== TYPER ? up : null;
  const next = me.skill === TYPER ? stepsOf(me.id).find((k) => k.skill !== TYPER) : null;
  const from = type ? nodes.find((n) => n.id === type.parent) : me.skill === TYPER ? up : null;
  const link = (text, id) => h('button', { class: 'ap-link', text, onclick: () => selectNode(id) });
  const parts = [
    from ? link(`${t('apFrom')}${from.text ? ` “${from.text}”` : ''}`, from.id) : null,
    type ? link(t('apTypedBy', { type: type.summary || '' }), type.id) : null,
    next ? link(t('apTypeOf', { skill: next.skill }), next.id) : null,
  ].filter(Boolean);
  return parts.length ? h('div', { class: 'ap-place' }, parts) : null;
}

function outlineView() {
  const lines = outline();
  if (!lines.length) return null;
  return h('div', { class: 'ap-outline' }, h('div', { class: 'ap-label', text: t('apOutline') }),
    h('ol', {}, lines.map(({ step, type, depth }) => h('li', { style: `padding-left:${6 + depth * 16}px`, 'data-step': step.id,
      'aria-selected': String(S.node === step.id || S.node === type?.id), class: step.status, onclick: () => selectNode(step.id) },
      h('span', { class: `ap-mark${step.status === 'ok' && !step.confirmed ? ' wait' : ''}`, text: mark(step) }),
      step.edge || type?.edge ? h('span', { class: 'edge', text: String(type?.edge || step.edge) }) : null,
      h('span', { class: 'ap-piece', text: (type || step).text ? `“${(type || step).text}”` : depth ? '' : t('apWholeSentence') }),
      h('span', { class: `badge ${step.kind}`, text: kindOf(step, type) }),
      step.status === 'ok' && step.skill !== TYPER && step.summary ? h('span', { class: 'ap-sum', text: step.summary }) : null))),
    h('div', { class: 'note', text: t('apOutlineHelp') }));
}

function editBox(d) {
  const area = h('textarea', { rows: 12, class: 'code ap-edit' });
  area.value = jsonText(d.output ?? Object.fromEntries(Object.keys(d.emit || {}).map((k) => [k, ''])));
  const err = h('div', { class: 'err' });
  return h('div', { class: 'ap-box' }, area, err, h('div', { class: 'row' },
    h('button', { class: 'btn primary ap-save', text: t('apSave'), onclick: async () => {
      let value;
      try { value = JSON.parse(area.value); } catch (e) { err.textContent = t('apBadJson', { e: e.message }); return; }
      ui.editing = false;
      const r = await saveOutput(value).catch((e) => ({ status: 'error', error: e.message }));
      if (r?.status === 'error') toast(`${t('error')}: ${r.error}`, 7000);
    } }),
    h('button', { class: 'btn', text: t('apCancel'), onclick: () => { ui.editing = false; render(); } })));
}

function hintBox(d) {
  const area = h('textarea', { rows: 3, class: 'ap-hint', placeholder: t('apHintPlaceholder') });
  area.value = d.hint || '';
  const go = () => {
    const v = area.value.trim();
    if (!v) { area.focus(); return; }
    ui.hinting = false;
    runNode(d.id, { hint: v });
  };
  area.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); }
  });
  setTimeout(() => area.focus());
  return h('div', { class: 'ap-box' }, area, h('div', { class: 'row' },
    h('button', { class: 'btn primary ap-hint-go', text: t('apHintGo'), onclick: go }, h('kbd', { text: 'Enter' })),
    h('button', { class: 'btn', text: t('apCancel'), onclick: () => { ui.hinting = false; render(); } })));
}

function stepCard(d, main) {
  const help = t(`apHelp.${d.skill}`);
  const penman = d.status === 'ok' ? outputPenman(d.skill, d.output, d.input) : null;
  const k = (S.episode?.nodes || []).filter((n) => n.status !== 'pending').findIndex((n) => n.id === d.id) + 1;
  const model = d.kind !== 'rule';
  return h('div', { class: 'ap-card' },
    h('div', { class: 'ap-head' }, h('span', { class: `badge ${d.kind}`, text: d.skill }), h('span', { class: 'note', text: t(`apKind.${d.kind}`) }),
      h('span', { class: 'grow' }), h('span', { class: 'note', text: t('apStep', { k: k || 1 }) })),
    pieceView(d), placeView(d),
    h('div', { class: 'ap-label', text: t('apDecides') }),
    h('div', { class: 'ap-help', text: help === `apHelp.${d.skill}` ? d.skill : help }),
    skillView(d),
    d.status === 'error' ? h('div', { class: 'card err' }, t('apError', { e: d.error || '' }), h('div', { class: 'note', text: t('apErrorHelp') })) : null,
    d.status === 'ok' ? [
      h('div', { class: 'ap-label', text: t('apAnswer') }),
      d.human && !d.loaded && !d.origin ? h('div', { class: 'note', text: t('apHuman') }) : null,
      h('pre', { class: 'block ap-answer', text: penman || jsonText(d.output) }),
      askedView(d), lookedView(d), handsOn(d),
    ] : null,
    d.status === 'pending' ? h('div', { class: 'note', text: t('apNotRun') }) : null,
    itemDone() ? h('div', { class: 'ok ap-done', text: t('apDoneNote') }) : null,
    ui.editing ? editBox(d) : ui.hinting ? hintBox(d) : h('div', { class: 'ap-actions' },
      model && d.status !== 'pending' ? h('button', { class: 'btn ap-open-hint', disabled: S.running > 0, text: t('apHint'), onclick: () => { ui.hinting = true; render(); } }, h('kbd', { text: 'Tab' })) : null,
      d.status !== 'pending' ? h('button', { class: 'btn ap-open-edit', disabled: S.running > 0, text: t('apEdit'), onclick: () => { ui.editing = true; render(); } }) : null,
      h('span', { class: 'grow' }),
      main ? h('button', { class: 'btn primary ap-main', text: main.text, onclick: main.run }, h('kbd', { text: 'Enter' })) : null));
}

function restCard(main) {
  const ep = S.episode;
  const wave = t(`apWave.${S.wave}`);
  let body;
  if (ep?.error) {
    const needs = ep.needs || [];
    body = [h('div', { class: 'warn', text: needs.length ? t('apNeeds', { list: needs.map(([w, k]) => `${t(`apWave.${w}`)} #${k + 1}`).join(', ') }) : ep.error }),
      needs.length ? h('button', { class: 'btn', text: t('apGo'), onclick: () => toWave(needs[0][0], needs[0][1]) }) : null];
  } else if (!ep?.started) body = h('div', { class: 'note', text: t('apStartHelp') });
  else if (itemDone()) {
    const last = S.item + 1 >= sents().length;
    body = h('div', { class: 'ok', text: last && S.wave === DOCUMENT_WAVE ? t('apAllDone') : t('apSentenceDone', { wave }) });
  }
  return h('div', { class: 'ap-card' }, pieceView(null), body,
    h('div', { class: 'ap-actions' }, h('span', { class: 'grow' }),
      main ? h('button', { class: 'btn primary ap-main', text: main.text, onclick: main.run }, h('kbd', { text: 'Enter' })) : null));
}

function workingCard() {
  const live = [...S.live.entries()].find(([k]) => k.startsWith(`${S.wave}|${S.item}|`));
  const node = live ? S.episode?.nodes.find((n) => `${S.wave}|${S.item}|${n.id}` === live[0]) : null;
  const skill = node?.skill || S.detail?.skill || '…';
  const help = t(`apHelp.${skill}`);
  return h('div', { class: 'ap-card' }, pieceView(S.detail?.id === node?.id ? S.detail : null),
    h('div', { class: 'loading' }, h('span', { class: 'spinner' }), t('apWorking', { skill })),
    h('div', { class: 'ap-help', text: help === `apHelp.${skill}` ? '' : help }));
}

// ------------------------------------------------------------------ the page

function header() {
  const waves = [SENTENCE_WAVE, DOCUMENT_WAVE].filter((w) => S.desc.waves.some((x) => x.name === w));
  return h('div', { class: 'ap-top' },
    h('div', { class: 'seg ap-waves' }, waves.map((w) => h('button', { 'aria-pressed': String(S.wave === w), text: t(`apWave.${w}`), onclick: () => toWave(w, S.item) }))),
    h('span', { class: 'note', text: t(`apWaveHelp.${S.wave}`) }),
    h('span', { class: 'grow' }),
    h('button', { class: 'btn sm', disabled: S.item === 0, text: t('apPrev'), onclick: () => goSentence(S.item - 1) }),
    h('strong', { text: t('apSentence', { i: S.item + 1, n: sents().length }) }),
    h('button', { class: 'btn sm', disabled: S.item + 1 >= sents().length, text: t('apNextSentence'), onclick: () => goSentence(S.item + 1) }));
}

/**
 * The sentence's UMR text with every node in it a thing to click, as the boxes of the drawing are:
 * a variable (with its concept where the node is written) shows the step that wrote it, and the
 * nodes of the step on screen are marked.
 */
function umrText(g, pick) {
  const by = new Map(g.nodes.map((n) => [n.var, n]));
  const text = `${g.penman || ''}${g.document ? `\n\n${g.document}` : ''}`;
  const vars = [...by.keys()].sort((a, b) => b.length - a.length).map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!vars.length) return h('pre', { class: 'block ap-umr', text });
  const re = new RegExp(`(?<![\\w-])(${vars.join('|')})(\\s*/\\s*[^\\s()]+)?(?![\\w-])`, 'g');
  const parts = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    const n = by.get(m[1]);
    parts.push(text.slice(at, m.index), h('span', { class: `ap-var${S.wave === SENTENCE_WAVE && n.node && n.node === S.node ? ' on' : ''}`,
      'data-var': m[1], text: m[0], onclick: () => pick(m[1]) }));
    at = m.index + m[0].length;
  }
  parts.push(text.slice(at));
  return h('pre', { class: 'block ap-umr' }, parts);
}

async function drawGraph(el) {
  const key = `${S.skillset}|${S.doc}|${S.item}|${S.graphStamp}|${S.node}|${S.wave}`;
  if (ui.graph?.key !== key) {
    try {
      const g = await sentenceGraph(S.item);
      ui.graph = { key, g };
    } catch { return; }
    if (S.mode !== 'apprentice') return;
  }
  const g = ui.graph.g;
  const tabs = h('div', { class: 'seg ap-view' }, ['drawing', 'text'].map((v) => h('button', { 'aria-pressed': String(ui.view === v),
    text: t(v === 'drawing' ? 'apViewDrawing' : 'apViewText'), onclick: () => { ui.view = v; ui.drawn = ''; render(); } })));
  const head = h('div', { class: 'row' }, h('div', { class: 'ap-label grow', text: t(S.wave === DOCUMENT_WAVE ? 'apDocSoFar' : 'apSoFar') }), tabs);
  if (!g.nodes.length) { clear(el, head, h('div', { class: 'note', text: t('apEmptyGraph') })); return; }
  // a node of the drawing shows the step that wrote it (the sentence wave's steps)
  const pick = (v) => { const n = g.nodes.find((x) => x.var === v); if (n?.node && S.wave === SENTENCE_WAVE) selectNode(n.node).catch(() => {}); };
  clear(el, head,
    S.wave === DOCUMENT_WAVE ? relationsBlock(g) : null,
    ui.view === 'text' ? umrText(g, pick)
      : graphPanel(g, { onPick: pick, docRelations: false, help: '' }));
}

function draw() {
  const el = document.getElementById('focus');
  if (S.mode !== 'apprentice' || !S.desc) return;
  if (S.wave !== SENTENCE_WAVE && S.wave !== DOCUMENT_WAVE) {      // nothing is generated ahead here
    if (!ui.switching) { ui.switching = true; selectWave(SENTENCE_WAVE).finally(() => { ui.switching = false; }); }
    return;
  }
  if (el.dataset.view !== 'apprentice') {
    el.dataset.view = 'apprentice';
    clear(el, h('div', { class: 'ap' }, h('div', { class: 'ap-header' }),
      h('div', { class: 'ap-cols' }, h('div', { class: 'ap-graph' }), h('div', { class: 'ap-side' }, h('div', { class: 'ap-tree' }), h('div', { class: 'ap-step' })))));
    el.querySelector('.ap-graph').addEventListener('click', (e) => { if (e.target.closest('.graph-tools')) ui.drawn = ''; }, true);
    ui.drawn = '';
  }
  // a step that has just come to wait for its check is put on screen; after that, whatever is clicked stays
  const first = waiting();
  const follow = `${S.skillset}|${S.doc}|${S.wave}|${S.item}|${first?.id || ''}`;
  if (!S.running && ui.follow !== follow) {
    ui.follow = follow;
    if (first && S.node !== first.id) { selectNode(first.id); return; }
  }
  const d = S.detail && S.episode?.nodes.some((n) => n.id === S.detail.id) ? S.detail : null;
  if (ui.node !== `${S.wave}|${S.item}|${d?.id}`) Object.assign(ui, { node: `${S.wave}|${S.item}|${d?.id}`, editing: false, hinting: false });
  // drawn again only when something it shows changed, so that what is being typed stays
  const sig = JSON.stringify([S.skillset, S.doc, S.wave, S.item, d?.id, d?.status, d?.confirmed, d?.human, S.running > 0, [...S.live.keys()],
    S.graphStamp, S.episode?.error, S.episode?.nodes.map((n) => `${n.status}${n.confirmed ? 1 : 0}`).join(), ui.editing, ui.hinting, ui.view, getLang()]);
  if (sig === ui.drawn) return;
  ui.drawn = sig;
  clear(el.querySelector('.ap-header'), header());
  const main = primary();
  clear(el.querySelector('.ap-tree'), outlineView());
  clear(el.querySelector('.ap-step'), S.running > 0 ? workingCard() : d && !S.episode?.error ? stepCard(d, main) : restCard(main));
  drawGraph(el.querySelector('.ap-graph'));
}

onRender(draw, { mode: 'apprentice' });

document.addEventListener('keydown', (e) => {
  if (S.mode !== 'apprentice' || (e.key !== 'Enter' && e.key !== 'Tab') || e.shiftKey || !freeKey(e) || S.running > 0) return;
  if (e.key === 'Tab') {
    const now = (S.episode?.nodes || []).find((n) => n.id === S.node);
    if (!now || now.kind === 'rule' || now.status === 'pending' || ui.editing) return;
    e.preventDefault();
    ui.hinting = true;
    render();
    return;
  }
  const main = primary();
  if (!main) return;
  e.preventDefault();
  main.run();
});
