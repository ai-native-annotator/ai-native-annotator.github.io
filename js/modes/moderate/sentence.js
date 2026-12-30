/**
 * Moderate mode, one sentence: a new version in the middle of attention, and every annotator's
 * own annotation beside it. No annotation is the base.
 *
 *   main    the sentence as the new version has it now. What every annotator shares is plain; a
 *           place not decided yet is amber (it reads as the first annotator has it for now, a
 *           graph having no holes, with the other reading beside it); a place decided is blue
 *           where this version has it and grey where it was not taken
 *   beside  one column for each annotator's own annotation
 *   below   the places that differ, one by one, each reading with whose it is: decided as one of
 *           the annotators has it (the version is changed when it reads otherwise), or in the
 *           moderator's own words (a model proposes the change for them)
 *
 * Everything comes from the page's Python (sp_bridge `iaa_overview`), worked out against the
 * new version as it is now: a reading that was taken is in it, and what the moderator changed by
 * hand in the expert mode is compared like the rest. Pointing at a difference marks its lines in
 * the main view. A sentence is done when no place is open. A model can adjudicate a sentence
 * again: what it decided is opened and asked once more.
 */

import { h, clear, toast, download, loading, composing, extLink } from '../../infra/dom.js';
import { S, selectItem, sentenceGraph } from '../../state/session.js';
import { runPanel, applyPanel, applyBySentence } from '../../state/panel.js';
import { py } from '../../infra/py.js';
import { changeLine, changeList, markedLines } from '../../components/change-line.js';
import { setMode } from '../../state/modes.js';
import { sentenceLine, lightVars, refVars } from '../../components/text-view.js';
import { t } from '../../i18n/index.js';
import { ui, session, update, SCORES, COMPARE, CHANGE, pct, total, hash, resultText, seedOf, othersOf, otherOf, closedOf, ordered, differing, pendingAt, again } from './state.js';
import { adjudicate, adjudicateAgain, reviewAgain, dismiss } from './adjudicate.js';
import { restart, allGraphs } from './work.js';

const busy = () => Boolean(ui.busy) || S.running > 0 || ui.asking !== null || Boolean(ui.hint?.busy);

// ------------------------------------------------------------------ deciding

/** Other readings taken: their changes applied to the new version's sentence, whose steps follow. */
async function accept(i, items) {
  const changes = items.flatMap((x) => x.changes);
  if (!changes.length || busy()) return;
  ui.busy = t('moApplying');
  again();
  try {
    // (what differs after this is still the other's difference, not a decision of the moderator's)
    update((s) => { if (s.known) delete s.known[i]; });
    const r = await applyPanel(CHANGE, i, changes);
    const failed = r.applied.find((a) => !a.ok);
    if (failed || r.problems.length) toast(failed ? t('fxCannot', { why: failed.why }) : r.problems.join(t('listSep')), 8000);
  } catch (e) {
    toast(e.message, 8000);
  }
  ui.busy = '';
  again();
}

/** The places decided for the reading the version already has: the other reading is not taken. */
function refuse(i, items, redraw = true) {
  update((s) => { s.closed = s.closed || {}; s.closed[i] = { ...(s.closed[i] || {}), ...Object.fromEntries(items.map((x) => [x.key, 'refused'])) }; });
  if (redraw) again();
}

/** Every open place decided as one annotator has it: their readings taken, and the places they share with the version kept. */
async function useAll(i, name, open) {
  if (busy()) return;
  const theirs = open.filter((x) => x.who.includes(name) && x.changes.length);
  refuse(i, open.filter((x) => x.same.includes(name)), !theirs.length);
  if (theirs.length) await accept(i, theirs);
}

/** Whose a reading is: the annotators who have it, or (nobody has it any more) the version as it now is. */
const whoHas = (names) => (names?.length ? names.join(', ') : t('moNow'));

/** A decision taken back: the difference is open again. */
function reopen(i, key) {
  update((s) => { if (s.closed?.[i]) delete s.closed[i][key]; });
  again();
}

/** What the model that words a decision is told about the difference, before the moderator's own words. */
const about = (it) => `Two annotators annotated this sentence differently in one place (${it.kind}${it.where ? `: ${it.where}` : ''}). `
  + `${it.same.length ? `Annotator ${it.same.join(', ')} has` : 'The graph as it is now has'}: ${it.base ?? 'nothing there'} (the graph reads so now). Annotator ${it.who.join(', ')} has: ${it.other ?? 'nothing there'}. `
  + 'The adjudicator decides this one place as follows; change only what that takes, and nothing else of the sentence:';

/** The moderator's own words about a difference go to the model, which proposes the change. */
async function askOwn(i, it, text) {
  if (!text || busy()) return;
  ui.hint = { i, key: it.key, text, busy: true, proposal: null, err: '' };
  again();
  try {
    const r = await runPanel(CHANGE, i, `${about(it)}\n${text}`);
    const changes = Array.isArray(r?.output?.changes) ? r.output.changes : [];
    Object.assign(ui.hint, { busy: false, proposal: { summary: r?.output?.summary || '', changes } });
  } catch (e) {
    Object.assign(ui.hint, { busy: false, err: e.message });
  }
  again();
}

/** The change proposed for the moderator's words applied (each change in the sentence it names); the difference is closed. */
async function applyOwn(i, it) {
  const p = ui.hint?.proposal;
  if (!p || busy()) return;
  ui.hint.busy = true;
  again();
  const { results } = await applyBySentence(CHANGE, p.changes, i);
  const failed = [...results.values()].find((a) => !a.ok);
  if (failed) toast(t('fxCannot', { why: failed.why }), 8000);
  else update((s) => { s.closed = s.closed || {}; s.closed[i] = { ...(s.closed[i] || {}), [it.key]: 'own' }; });
  ui.hint = failed ? { ...ui.hint, busy: false } : null;
  again();
}

/** The box where a difference is decided in the moderator's own words, and what the model proposes for them. */
function ownBox(i, it, hint) {
  const input = h('input', { type: 'text', class: 'md-own-text', value: hint.text || '', placeholder: t('moOwnPlaceholder'), disabled: hint.busy });
  input.addEventListener('input', () => { hint.text = input.value; });
  input.addEventListener('keydown', (e) => {
    if (composing(e)) return;
    if (e.key === 'Escape') { ui.hint = null; again(); }
    if (e.key === 'Enter') { e.preventDefault(); askOwn(i, it, input.value.trim()); }
  });
  const p = hint.proposal;
  setTimeout(() => { if (input.isConnected && !hint.busy && !p) input.focus(); });
  return h('div', { class: 'md-own-box' },
    h('div', { class: 'row' }, input,
      h('button', { class: 'btn sm md-own-ask', disabled: hint.busy, text: t('moOwnAsk'), onclick: () => askOwn(i, it, input.value.trim()) }),
      h('button', { class: 'btn sm ghost', disabled: hint.busy, text: t('cancel'), onclick: () => { ui.hint = null; again(); } })),
    hint.busy ? loading(t('fxThinking'), { sm: true }) : null,
    hint.err ? h('div', { class: 'err', text: hint.err }) : null,
    p ? h('div', { class: 'md-own-proposal' },
      h('div', { text: p.summary || (p.changes.length ? '' : t('fxNoChanges')) }),
      p.changes.length ? changeList(p.changes) : null,
      p.changes.length ? h('div', { class: 'row' },
        h('button', { class: 'btn sm primary md-own-apply', disabled: hint.busy, text: t('moOwnApply', { n: p.changes.length }), onclick: () => applyOwn(i, it) })) : null) : null);
}

// ------------------------------------------------------------------ what is shown

// the nodes of the whole document (Map variable -> node), for the words a variable stands for
let nodes = new Map();
/** The words of these variables marked in the text on screen. */
export const lightWords = (vars) => lightVars(nodes)(vars);
export const setNodes = (byVar) => { nodes = byVar; };
/** The variables written in what is under `root` made places to point at, each with its words after it. */
const glossed = (root, gloss = true) => refVars(root, nodes, { gloss, onHover: lightWords });

/** Pointing at a difference marks the lines of the main view that name its nodes, and their words in the text. */
function lightItem(it, on) {
  const vars = new Set([...it.at, ...it.changes.flatMap((c) => Object.values(c))].filter((v) => typeof v === 'string' && /^(s\d+\w*|new\d*-\S+)$/.test(v)));
  document.querySelectorAll('.md-main .md-line').forEach((ln) => {
    ln.classList.toggle('lit', on && ln.textContent.split(/[^\w-]+/).some((w) => vars.has(w)));
  });
  lightWords(on ? [...vars] : []);
}

/** One place the annotators read differently: each reading with whose it is, and the ways to decide it (one of them, or in one's own words). */
export function changeItem(s, i, it, where = null) {
  const other = it.who.join(', ');
  const kept = whoHas(it.same);
  const reading = (cls, who, x) => h('span', { class: `md-reading ${cls}` }, h('span', { class: 'md-by', text: who }), side(x));
  const how = closedOf(s, i)[it.key];
  const hint = ui.hint?.i === i && ui.hint.key === it.key ? ui.hint : null;
  const note = s.notes?.[i]?.[it.key];
  const side = (x) => h('span', { class: x === null || x === undefined ? 'note' : '', text: x ?? t('moNothing') });
  return h('li', { class: `md-change${how ? ' closed' : ''}`, 'data-kind': it.kind, onmouseenter: () => lightItem(it, true), onmouseleave: () => lightItem(it, false) },
    h('div', { class: 'md-change-what' }, h('span', { class: 'md-kind', text: t(`moKind.${it.kind}`) }),
      where || (it.where ? h('span', { class: 'md-where', text: it.where }) : null),
      reading('md-old', kept, it.base), h('span', { class: 'note', text: '｜' }), reading('md-new', other, it.other)),
    it.changes.length ? glossed(h('div', { class: 'change-list md-ops' }, it.changes.map((c) => h('div', { class: 'change-op note', text: changeLine(c) })))) : null,
    it.why ? h('div', { class: 'warn md-why', text: t('moByHand', { why: it.why }) }) : null,
    it.problem && !how ? h('div', { class: 'warn md-why', text: t('fxCannot', { why: it.problem }) }) : null,
    note && !how ? h('div', { class: 'warn md-why md-model-note', text: t(note.how === 'failed' ? 'moModelFailed' : 'moModelNeither', { why: note.why, should: note.should || '–' }) }) : null,
    how ? h('div', { class: 'row' }, h('span', { class: 'md-how', text: t(how === 'own' ? 'moOwn' : how === 'model' ? 'moByModel' : 'moRefused', { who: kept }) }),
      h('button', { class: 'btn sm link md-reopen', text: t('moReopen'), onclick: () => reopen(i, it.key) }))
      : h('div', { class: 'row md-acts' },
        h('button', { class: 'btn sm md-refuse', disabled: busy(), text: t(it.same.length ? 'moUse' : 'moKeepNow', { who: kept }), onclick: () => refuse(i, [it]) }),
        h('button', { class: 'btn sm md-accept', disabled: busy() || !it.changes.length, text: t('moUse', { who: other }), onclick: () => accept(i, [it]) }),
        h('button', { class: 'btn sm md-own', disabled: busy(), text: t('moOwnWords'), onclick: () => { ui.hint = { i, key: it.key, text: '', busy: false, proposal: null, err: '' }; again(); } })),
    hint ? ownBox(i, it, hint) : null);
}

/** The places that differ: those still open (all decided as one annotator has them, if one likes), those decided, and those where the seed's reading was not taken. */
function changesBlock(s, i, items, away) {
  const closed = closedOf(s, i);
  const open = items.filter((x) => !closed[x.key]);
  const done = items.filter((x) => closed[x.key]);
  const names = s.annotators.map((a) => a.name);
  const forAll = (n) => open.filter((x) => (x.who.includes(n) && x.changes.length) || x.same.includes(n)).length;
  const asked = (s.log?.[i] || []).length > 0;
  return h('section', { class: 'md-changes' },
    h('div', { class: 'row md-changes-head' },
      h('h4', { class: 'fx-h', text: t('moChanges', { n: open.length }) }),
      h('span', { class: 'spacer' }),
      !asked && open.some((x) => x.changes.length) ? h('button', { class: 'btn sm primary md-auto', disabled: busy(), title: t('moAutoTitle'), text: t('moAuto'), onclick: () => adjudicate([i]) }) : null,
      asked ? h('button', { class: 'btn sm md-auto-again', disabled: busy(), title: t('moAutoAgainTitle'), text: t('moAutoAgain', { n: (s.rounds?.[i] || 1) + 1 }), onclick: () => adjudicateAgain(i) }) : null,
      open.length > 1 ? names.map((n) => h('button', { class: 'btn sm md-use-all', 'data-who': n, disabled: busy() || !forAll(n), text: t('moUseAll', { who: n, n: forAll(n) }), onclick: () => useAll(i, n, open) })) : null),
    open.length ? h('ul', { class: 'md-change-list' }, open.map((it) => changeItem(s, i, it)))
      : h('div', { class: 'md-same md-done', text: t(items.length ? 'moAllDecided' : 'moNoDifferences') }),
    done.length ? h('details', { class: 'md-closed', open: done.length < 4 }, h('summary', { text: t('moDecided', { n: done.length }) }),
      h('ul', { class: 'md-change-list' }, done.map((it) => changeItem(s, i, it)))) : null,
    away.length ? h('details', { class: 'md-away' }, h('summary', { text: t('moAway', { who: seedOf(s, i), n: away.length }) }),
      h('ul', { class: 'md-change-list' }, away.map((it) => h('li', { class: 'md-was', 'data-kind': it.kind, onmouseenter: () => lightItem(it, true), onmouseleave: () => lightItem(it, false) },
        h('div', { class: 'md-change-what' }, h('span', { class: 'md-kind', text: t(`moKind.${it.kind}`) }), it.where ? h('span', { class: 'md-where', text: it.where }) : null,
          h('span', { class: 'md-reading md-new' }, h('span', { class: 'md-by', text: whoHas(it.same) }), it.base ?? t('moNothing')), h('span', { class: 'note', text: '｜' }),
          h('span', { class: 'md-reading md-old' }, h('span', { class: 'md-by', text: it.who.join(', ') }), it.other ?? t('moNothing'))),
        h('div', { class: 'row md-acts' }, h('button', { class: 'btn sm md-back', disabled: busy() || !it.changes.length, text: t('moPutBack', { who: seedOf(s, i) }), onclick: () => accept(i, [it]) })))))) : null);
}

/** A sentence's graph, then its document-level annotation: every variable can be pointed at (its words are marked in the text), and those of the document level say what they stand for. */
const twoParts = (graph, gap, doc) => [glossed(h('span', { class: 'md-graph-part' }, graph), false), gap, glossed(h('span', { class: 'md-doc-part' }, doc))];

const AD = { del: 'ad-sug', add: 'ad-not', chg: 'ad-not' };
// (a place not decided yet: the reading the version has for now, and the other one)
const coloured = (list) => markedLines(list, { cls: (m, x) => (x.o ? (m === 'del' ? 'ad-open' : 'ad-open ad-alt') : AD[m] || ''), line: 'md-line' });
const prLink = (who) => (who?.url ? extLink(who.url, who.number ? t('moOpenPr', { n: who.number }) : t('moBranch', { name: who.branch || who.name }), { class: 'note' }) : null);

/** The main view: the new version's sentence now, in colours (shared; not decided yet; decided and in it; decided and not in it). */
function mainColumn(s, i, g, ov) {
  const text = twoParts(ov.lines ? coloured(ov.lines) : g?.penman || '', ov.lines ? '\n' : '\n\n',
    ov.lines && ov.doc_lines ? coloured(ov.doc_lines) : ov.lines ? h('span', { class: 'md-line', text: g?.document || '' }) : g?.document || '');
  const only = h('input', { type: 'checkbox', class: 'md-only', checked: Boolean(ui.only) });
  only.addEventListener('change', () => { ui.only = only.checked; again(); });
  return h('section', { class: 'md-col md-new-version md-main' },
    h('header', { class: 'row' }, h('strong', { class: 'md-main-title', text: t((s.log?.[i] || []).length ? 'moMainModel' : 'moMain') }),
      s.taken[i]?.edited ? h('span', { class: 'note', text: t('moChanged') }) : null,
      h('span', { class: 'spacer' }), ov.lines ? h('label', { class: 'note md-only-label' }, only, t('moOnlyDiff')) : null),
    h('pre', { class: `code md-text${ov.lines ? ' penman-preview' : ''}${ui.only ? ' only-diff' : ''}` }, text),
    ov.lines ? h('div', { class: 'note md-legend' }, h('span', { text: t('moLegendShared') }), ' · ',
      h('span', { class: 'ad-open', text: t('moLegendOpen', { who: seedOf(s, i) }) }), ' · ',
      h('span', { class: 'ad-sug', text: t('moLegendSug') }), ' · ', h('span', { class: 'ad-not', text: t('moLegendNot') })) : null);
}

/** One annotator's own annotation of the sentence, read beside the new version (its nodes under the version's names where they correspond). */
function annotatorColumn(s, ov, name) {
  return h('section', { class: 'md-col md-other', 'data-who': name },
    h('header', { class: 'row' }, h('strong', { class: 'md-who', text: name }), prLink(s.annotators.find((x) => x.name === name))),
    h('pre', { class: 'code md-text' }, twoParts(ov.text[name]?.graph || '', '\n\n', ov.text[name]?.document || '')));
}

/** Everything decided for the document so far, as a file: for comparing a model's adjudication with a person's. */
function exportLog() {
  const s = session();
  download(`${String(S.doc).replace(/\.[^.]+$/, '')}.adjudication.json`, JSON.stringify({ document: S.doc, annotators: s.annotators.map((a) => a.name),
    taken: s.taken, closed: s.closed || {}, log: s.log || {}, rounds: s.rounds || {}, points: s.points || {}, notes: s.notes || {} }, null, 2), 'application/json');
}

// ------------------------------------------------------------------ what a model adjudicating decided, and what it still doubts

/** The model's decisions for the sentence, stage by stage: what the place had, what was chosen, and why. */
function decisions(s, i) {
  const log = s.log?.[i] || [];
  if (!log.length) return null;
  const chosen = (e) => (e.how === 'taken' ? `${e.choice}: ${e.options.find((o) => o.who.includes(e.choice))?.value ?? t('moNothing')}`
    : e.how === 'kept' ? `${whoHas(e.same)}: ${e.current ?? t('moNothing')}` : t(`moHow.${e.how}`));
  return h('details', { class: 'md-log', open: log.length < 6 }, h('summary', { text: t('moLog', { n: log.length, model: log[log.length - 1].model || '' }) }),
    h('table', { class: 'legend md-table' }, h('thead', {}, h('tr', {}, [t('moLogStage'), t('moLogWhere'), t('moLogOptions'), t('moLogChoice'), t('moLogWhy')].map((x) => h('th', { text: x })))),
      h('tbody', {}, log.map((e) => h('tr', { class: `md-log-${e.how}` },
        h('td', { class: 'note', text: `${e.round > 1 ? `#${e.round} ` : ''}${t(`moStage.${e.stage}`)}` }), h('td', { text: e.where || t(`moKind.${e.kind}`) }),
        h('td', { class: 'note', text: [`${whoHas(e.same)}: ${e.current ?? t('moNothing')}`, ...e.options.map((o) => `${o.who.join(', ')}: ${o.value ?? t('moNothing')}`)].join(' · ') }),
        h('td', { class: 'md-log-choice', text: chosen(e) }), h('td', { class: 'note', text: `${e.why}${e.should ? ` → ${e.should}` : ''}` }))))),
    h('button', { class: 'btn sm link md-export-log', text: t('moExportLog'), onclick: exportLog }));
}

/** What the reviews of the adjudicated sentence pointed out: a few places that may still be wrong. */
function reviewPoints(s, i) {
  const points = s.points?.[i] || [];
  const rounds = s.reviews?.[i] || 0;
  if (!rounds && !(s.log?.[i] || []).length) return null;
  const open = points.filter((p) => !p.dismissed).length;
  return h('section', { class: 'md-review' },
    h('div', { class: 'row' }, h('h4', { class: 'fx-h', text: t('moReview', { n: open, rounds }) }), h('span', { class: 'spacer' }),
      h('button', { class: 'btn sm md-review-again', disabled: busy(), text: t('moReviewAgain'), onclick: () => reviewAgain(i) })),
    points.length ? h('ul', { class: 'md-change-list' }, points.map((p, k) => h('li', { class: `md-point${p.dismissed ? ' closed' : ''}` },
      h('div', { class: 'md-change-what' }, h('span', { class: 'md-kind', text: t('moRound', { n: p.round }) }), h('span', { class: 'md-where', text: p.about }), h('span', { text: p.issue })),
      p.suggestion ? h('div', { class: 'note', text: t('moSuggest', { s: p.suggestion }) }) : null,
      p.dismissed ? h('span', { class: 'md-how', text: t('moLooked') })
        : h('div', { class: 'row md-acts' }, h('button', { class: 'btn sm md-dismiss', text: t('moDismiss'), onclick: () => dismiss(i, k) }),
          h('button', { class: 'btn sm md-edit', text: t('moEdit'), onclick: () => { toast(t('moBack')); setMode('expert'); } })))))
      : h('div', { class: 'md-same md-done', text: t(rounds ? 'moReviewClean' : 'moReviewNone') }));
}

// ------------------------------------------------------------------ what a model says about the differences

const remarkKey = (i, a, b) => `${i}|${a}|${b}`;

async function ask(list) {
  const s = session();
  for (const i of list) {
    if (S.cancel && i !== list[0]) break;
    const [a, b] = ordered(s, seedOf(s, i), otherOf(s, i));
    ui.asking = i;
    again();
    try {
      const r = await runPanel(COMPARE, i, '', { pair: [a, b] });
      update((x) => { x.remarks[remarkKey(i, a, b)] = { ...r.output, model: r.model }; });
    } catch (e) {
      toast(e.message, 9000);
      break;
    }
  }
  ui.asking = null;
  again();
}

function remarks(s, i, open) {
  const [a, b] = ordered(s, seedOf(s, i), otherOf(s, i));
  const r = s.remarks[remarkKey(i, a, b)];
  const others = othersOf(s, i);
  const buttons = h('div', { class: 'row' },
    others.length > 1 ? h('select', { class: 'md-against', title: t('moAgainst'), onchange: (e) => { update((x) => { x.against = e.target.value; }); ui.detail = null; again(); } },
      others.map((n) => h('option', { value: n, text: `${seedOf(s, i)} · ${n}`, selected: n === otherOf(s, i) }))) : null,
    h('button', { class: 'btn sm md-ask', disabled: busy(), text: t('moAsk'), onclick: () => ask([i]) }),
    open.length > 1 ? h('button', { class: 'btn sm md-ask-all', disabled: busy(), text: t('moAskAll', { n: open.length }), onclick: () => ask(open) }) : null,
    ui.asking !== null ? loading(t('moAsking', { n: ui.asking + 1 }), { sm: true, tag: 'span' }) : null);
  if (!r) return h('div', { class: 'md-remarks' }, buttons);
  return h('div', { class: 'md-remarks' }, h('h4', { class: 'fx-h', text: `${t('moModel')}${r.model ? ` · ${r.model}` : ''}` }),
    r.summary ? h('div', { class: 'md-summary', text: r.summary }) : null,
    h('ul', { class: 'md-remark-list' }, (r.differences || []).map((x) => h('li', {},
      h('div', {}, h('strong', { text: x.about || '' }), ' ',
        h('span', { class: `md-prefer md-prefer-${x.prefer}`, text: t(`moPrefer.${x.prefer}`, { a, b }) })),
      h('div', { class: 'md-ab' }, h('span', { text: `${a}: ${x.a || ''}` }), h('span', { text: `${b}: ${x.b || ''}` })),
      h('div', { class: 'note', text: x.why || '' })))),
    buttons);
}

// ------------------------------------------------------------------ the sentence

function agreement(s) {
  const names = s.annotators.map((a) => a.name);
  const [a, b] = ordered(s, seedOf(s, S.item), otherOf(s, S.item));
  return h('details', { class: 'md-agreement', open: !ui.folded }, h('summary', { text: t('moAgreement', { n: ui.summary.count }), onclick: () => { ui.folded = !ui.folded; } }),
    h('table', { class: 'legend md-table', title: t('moAncast') }, h('thead', {}, h('tr', {}, h('th', {}), SCORES.map((k) => h('th', { text: t(`mo${k[0].toUpperCase()}${k.slice(1)}`) })), h('th', { text: t('moSame') }))),
      h('tbody', {}, ui.summary.pairs.map((p) => h('tr', { class: names.length > 2 && p.a === a && p.b === b ? 'on' : '' },
        h('td', { text: `${p.a} · ${p.b}` }), SCORES.map((k) => h('td', { text: pct(p[k]) })), h('td', { text: `${p.same}/${ui.summary.count}` }))))),
    h('div', { class: 'note', text: t('moAncast') }));
}

/** The new version's sentence: what is left to decide, and the way to change it by hand. */
function result(s, i, g, left) {
  const tk = s.taken[i];
  return h('section', { class: 'md-result' }, h('h4', { class: 'fx-h', text: t('moResult') }),
    h('div', { class: left ? 'warn' : 'md-decided', text: !tk ? t('moNoBase') : left ? t('moLeft', { n: left }) : t('moNoneLeft') }),
    tk && g?.penman ? h('details', {}, h('summary', { text: 'UMR' }), h('pre', { class: 'code md-text' }, twoParts(g.penman, '\n\n', g.document || ''))) : null,
    tk ? h('div', { class: 'row' }, h('button', { class: 'btn sm md-edit', text: t('moEdit'), onclick: () => { toast(t('moBack')); setMode('expert'); } }),
      h('button', { class: 'btn sm ghost md-restart', disabled: busy(), title: t('moRestartTitle'), text: t('moRestart'), onclick: () => restart(S.item) })) : null);
}

export async function drawMain(el) {
  const s = session();
  const i = S.item;
  const info = ui.summary.sentences[i];
  const other = otherOf(s, i);
  const key = `${S.doc}|${i}|${seedOf(s, i)}|${other}|${S.graphStamp}|${Object.keys(closedOf(s, i)).sort().join('§')}`;
  if (ui.detail?.key !== key) {
    try {
      const differs = !info.same && Boolean(other);
      const [d, g, keys] = await Promise.all([differs ? py('iaa_overview', { i, closed: Object.keys(closedOf(s, i)), seed: seedOf(s, i) }) : { names: [], items: [], text: {}, lines: null, doc_lines: null },
        sentenceGraph(i).catch(() => null), differs ? py('iaa_keys', { i, base: seedOf(s, i) }) : []]);
      if (S.item !== i || S.mode !== 'moderate' || ui.view !== 'sentence') return;
      ui.detail = { key, d, g };
      // the merged version's sentence is not what was put in any more: the moderator changed it
      const mark = hash(resultText(g));
      const tk = s.taken[i];
      if (tk && tk.mark !== undefined && !tk.edited && mark !== tk.mark) update((x) => { x.taken[i].edited = true; });
      // a difference that was not there before the moderator changed the sentence themselves (by
      // hand, or in words of their own) is their decision: it is not asked about
      const known = s.known?.[i];
      const own = known && known.mark !== mark ? keys.filter((k) => !known.keys.includes(k)) : [];
      if (differs) {
        update((x) => {
          x.known = { ...(x.known || {}), [i]: { mark, keys } };
          if (own.length) x.closed = { ...(x.closed || {}), [i]: { ...Object.fromEntries(own.map((k) => [k, 'own'])), ...(x.closed?.[i] || {}) } };
        });
      }
    } catch (e) {
      clear(el, h('div', { class: 'err', text: e.message }));
      return;
    }
  }
  const { d, g } = ui.detail;
  const graphs = await allGraphs();
  if (S.item !== i || S.mode !== 'moderate' || ui.view !== 'sentence' || ui.detail?.key !== key) return;
  setNodes(new Map(graphs.filter(Boolean).flatMap((x) => x.nodes.map((n) => [n.var, n]))));
  const now = session();
  const closed = closedOf(now, i);
  // a difference only the seed has is a place decided otherwise than the seed reads it: it is not one to decide
  const base = seedOf(now, i);
  const items = d.items.filter((x) => x.who.some((w) => w !== base));
  const away = d.items.filter((x) => !items.includes(x));
  const open = items.filter((x) => !closed[x.key]);
  // the changes still open, tried together on the sentence: drawn in colour; one that cannot be made says why
  const ops = open.flatMap((x) => x.changes.map((c) => ({ c, x })));
  const shown = `${key}|${open.map((x) => x.key).join('§')}`;
  if (ui.shown?.key !== shown) {
    const pv = ops.length ? await py('preview_changes', { i, name: CHANGE, changes: ops.map((o) => o.c) }).catch(() => null) : null;
    if (S.item !== i || S.mode !== 'moderate' || ui.detail?.key !== key) return;
    ui.shown = { key: shown, pv };
  }
  const { pv } = ui.shown;
  d.items.forEach((x) => { delete x.problem; });
  (pv?.applied || []).forEach((a, k) => { if (!a.ok && ops[k]) ops[k].x.problem = ops[k].x.problem || a.why; });

  const unsettled = differing().filter((k) => pendingAt(k) !== 0);
  const next = () => { const k = unsettled.find((x) => x > i) ?? unsettled.find((x) => x !== i); if (k !== undefined) selectItem(k); };
  const [a, b] = ordered(now, seedOf(now, i), other || seedOf(now, i));
  const f = ui.summary.pairs.find((p) => p.a === a && p.b === b)?.sentences[i];
  const was = el.scrollTop;
  clear(el, agreement(now),
    h('div', { class: 'fx-title' }, h('strong', { text: t('moSentence', { n: i + 1 }) }), h('span', { class: 'note', text: `/ ${total()}` })),
    sentenceLine(S.desc.doc.sents[i]?.index ?? i + 1, g?.tokens, S.desc.doc.sents[i]?.text),
    h('div', { class: 'note md-point-note', text: t('moPointNote') }),
    h('div', { class: info.same ? 'md-same' : 'note', text: info.same ? t('moAllSame') : !f || f.f === null ? t('moNoGraph') : t('moDiffer', { f: pct(f.f) }) }),
    info.same ? null : h('div', { class: 'md-cols', style: `--annotators:${d.names.length}` }, mainColumn(now, i, g, d), d.names.map((n) => annotatorColumn(now, d, n))),
    info.same ? null : changesBlock(now, i, items, away),
    info.same ? null : decisions(now, i),
    info.same ? null : reviewPoints(now, i),
    info.same || !items.length ? null : remarks(now, i, unsettled),
    result(now, i, g, info.same ? 0 : open.length),
    h('div', { class: 'row md-nav' }, h('button', { class: 'btn', disabled: i === 0, text: t('moPrev'), onclick: () => selectItem(i - 1) }),
      h('button', { class: 'btn primary md-next', text: t('moNext'), disabled: !unsettled.some((x) => x !== i), onclick: next })));
  el.scrollTop = was;
}
