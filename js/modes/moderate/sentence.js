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
import { changeLine, changeList } from '../../components/change-line.js';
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
  // (a person decides the place now: what the model said of it is not its reason any more)
  update((x) => { for (const it of items) if (x.reasons?.[i]) { delete x.reasons[i][it.key]; delete x.reasons[i][`@${it.place}`]; } });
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

/** A place is decided: whatever other reading of it is still listed afterwards is not asked about. */
function settle(i, items) {
  update((s) => { s.settled = s.settled || {}; s.settled[i] = { ...(s.settled[i] || {}), ...Object.fromEntries(items.map((x) => [x.place, true])) }; });
}

/**
 * The readings of the places already decided (`settle`) that are still listed are closed: with
 * three annotators, the reading taken at a place leaves the third one's as a difference.
 */
export function closeSettled(i, items) {
  const s = session();
  const todo = items.filter((x) => s.settled?.[i]?.[x.place] && !closedOf(s, i)[x.key]);
  if (todo.length) update((x) => { x.closed = x.closed || {}; x.closed[i] = { ...(x.closed[i] || {}), ...Object.fromEntries(todo.map((it) => [it.key, 'refused'])) }; });
}

/** Every open place decided as one annotator has it: their readings taken, and the places they share with the version kept. */
async function useAll(i, name, open) {
  if (busy()) return;
  const theirs = open.filter((x) => x.who.includes(name) && x.changes.length);
  settle(i, [...theirs, ...open.filter((x) => x.same.includes(name))]);
  refuse(i, open.filter((x) => x.same.includes(name)), !theirs.length);
  if (theirs.length) await accept(i, theirs);
}

/** Whose a reading is: the annotators who have it, or (nobody has it any more) the version as it now is. */
const whoHas = (names) => (names?.length ? names.join(', ') : t('moNow'));

/** A decision taken back: the place is open again. */
function reopen(i, group) {
  update((s) => { for (const it of group) { if (s.closed?.[i]) delete s.closed[i][it.key]; if (s.settled?.[i]) delete s.settled[i][it.place]; if (s.reasons?.[i]) { delete s.reasons[i][it.key]; delete s.reasons[i][`@${it.place}`]; } } });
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

// the node pointed at marked in every graph on screen (set by showSame, while the graphs are shown)
let markSame = null;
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
  const node = it.at.find((v) => nodes.has(v));
  if (node || !on) markSame?.(on ? node : null);
  lightWords(on ? [...vars] : []);
}

/** An annotator's number (1, 2, 3 ...), by which their readings are marked and coloured everywhere. */
const numOf = (s, name) => s.annotators.findIndex((a) => a.name === name) + 1;
/** Whose a reading is, as small numbers after it (each in its annotator's colour, its name in the title). */
const whoMarks = (s, names) => (names || []).map((n) => h('sup', { class: `who who-${numOf(s, n)}`, title: n, text: String(numOf(s, n)) }));

/**
 * One place the annotators read differently (`group`: the differences at it, a reading each):
 * every reading is a button that says the reading itself and whose it is; clicking one decides
 * the place so. It can also be decided in one's own words.
 */
export function placeCard(s, i, group, where = null) {
  const [first] = group;
  const closed = closedOf(s, i);
  const open = group.filter((x) => !closed[x.key]);
  const how = open.length ? null : closed[first.key];
  const hint = ui.hint?.i === i && group.some((x) => x.key === ui.hint.key) ? ui.hint : null;
  const pick = (cls, names, value, { onclick, disabled = false, title = '' }) => h('button', { class: `md-pick ${cls}${names.length ? ` who-b${numOf(s, names[0])}` : ''}`, disabled, title, onclick },
    h('span', { class: value === null || value === undefined ? 'md-pick-value note' : 'md-pick-value', text: value ?? t('moNothing') }), whoMarks(s, names));
  const taken = (it) => { settle(i, group); accept(i, [it]); };
  const kept = () => { settle(i, group); refuse(i, open); };
  return h('li', { class: `md-change${how ? ' closed' : ''}`, 'data-kind': first.kind, 'data-place': first.place, onmouseenter: () => lightItem(first, true), onmouseleave: () => lightItem(first, false) },
    h('div', { class: 'md-change-what' }, h('span', { class: 'md-kind', text: t(`moKind.${first.kind}`) }),
      where || h('span', { class: 'md-where' }, h('span', { class: 'md-where-vars', text: first.at.filter((v) => nodes.has(v)).join(' → ') }), ' ', first.where || '')),
    h('div', { class: 'md-picks' },
      pick(`md-refuse${how ? ' chosen' : ''}`, first.same, first.base, { onclick: kept, disabled: busy() || Boolean(how), title: t(first.same.length ? 'moPickSame' : 'moPickNow', { who: first.same.join(', ') }) }),
      (how ? group : open).map((it) => pick('md-accept', it.who, it.other, { onclick: () => taken(it), disabled: busy() || Boolean(how) || !it.changes.length,
        title: it.changes.length ? `${it.who.join(', ')}: ${it.changes.map(changeLine).join(' · ')}` : it.why || '' })),
      how ? null : h('button', { class: 'md-pick md-own', disabled: busy(), text: t('moOwnWords'), onclick: () => { ui.hint = { i, key: first.key, text: '', busy: false, proposal: null, err: '' }; again(); } })),
    open.map((it) => [
      it.why ? h('div', { class: 'warn md-why', text: t('moByHand', { why: it.why }) }) : null,
      it.problem ? h('div', { class: 'warn md-why', text: t('fxCannot', { why: it.problem }) }) : null,
      s.notes?.[i]?.[it.key] ? h('div', { class: 'warn md-why md-model-note', text: t(s.notes[i][it.key].how === 'failed' ? 'moModelFailed' : 'moModelNeither', { why: s.notes[i][it.key].why, should: s.notes[i][it.key].should || '–' }) }) : null]),
    how === 'model' ? modelWhy(s, i, group) : null,
    how ? h('div', { class: 'row' }, h('span', { class: 'md-how', text: t(how === 'own' ? 'moOwn' : how === 'model' ? 'moByModelSo' : 'moDecidedSo') }),
      h('button', { class: 'btn sm link md-reopen', text: t('moReopen'), onclick: () => reopen(i, group) })) : null,
    hint ? ownBox(i, group.find((x) => x.key === hint.key), hint) : null);
}

/** Why the model decided a place the way it did, read at the place itself (adjudicate.js keeps it by the difference's key). */
function modelWhy(s, i, items) {
  const r = items.flatMap((x) => [s.reasons?.[i]?.[x.key], s.reasons?.[i]?.[`@${x.place}`]]).find((x) => x?.why);
  return r ? h('div', { class: 'md-model-why' }, h('span', { class: 'md-model-why-by', text: t('moModelWhy', { model: r.model || t('moTheModel') }) }), r.why) : null;
}

/** Whether a difference is of the document-level annotation. */
export const isDocument = (it) => it.kind.startsWith('document');

/** Differences by the place they are at, in the order they come. */
export function byPlace(items) {
  const groups = new Map();
  for (const it of items) groups.set(it.place, [...(groups.get(it.place) || []), it]);
  return [...groups.values()];
}

/** The places that differ: those still open (all decided as one annotator has them, if one likes), those decided, and those where the seed's reading was not taken. */
function changesBlock(s, i, items, away) {
  const closed = closedOf(s, i);
  const open = items.filter((x) => !closed[x.key]);
  const done = byPlace(items).filter((g) => g.every((x) => closed[x.key]));
  const names = s.annotators.map((a) => a.name);
  const forAll = (n) => open.filter((x) => (x.who.includes(n) && x.changes.length) || x.same.includes(n)).length;
  const asked = (s.log?.[i] || []).length > 0;
  return h('section', { class: 'md-changes' },
    h('div', { class: 'row md-changes-head' },
      h('h4', { class: 'fx-h', text: t('moChanges', { n: byPlace(open).length }) }),
      h('span', { class: 'spacer' }),
      !asked && open.some((x) => x.changes.length) ? h('button', { class: 'btn sm primary md-auto', disabled: busy(), title: t('moAutoTitle'), text: t('moAuto'), onclick: () => adjudicate([i]) }) : null,
      asked ? h('button', { class: 'btn sm md-auto-again', disabled: busy(), title: t('moAutoAgainTitle'), text: t('moAutoAgain', { n: (s.rounds?.[i] || 1) + 1 }), onclick: () => adjudicateAgain(i) }) : null,
      open.length > 1 ? names.map((n) => h('button', { class: 'btn sm md-use-all', 'data-who': n, disabled: busy() || !forAll(n), onclick: () => useAll(i, n, open) }, t('moUseAll', { who: n, n: forAll(n) }), whoMarks(s, [n]))) : null),
    open.length ? h('ul', { class: 'md-change-list' }, byPlace(items).filter((g) => g.some((x) => !closed[x.key])).map((g) => placeCard(s, i, g)))
      : h('div', { class: 'md-same md-done', text: t(items.length ? 'moAllDecided' : 'moNoDifferences') }),
    done.length ? h('details', { class: 'md-closed', open: done.length < 4 }, h('summary', { text: t('moDecided', { n: done.length }) }),
      h('ul', { class: 'md-change-list' }, byPlace(items).filter((g) => g.every((x) => closed[x.key])).map((g) => placeCard(s, i, g)))) : null,
    away.length ? h('details', { class: 'md-away' }, h('summary', { text: t('moAway', { who: seedOf(s, i), n: away.length }) }),
      h('ul', { class: 'md-change-list' }, away.map((it) => h('li', { class: 'md-was', 'data-kind': it.kind, onmouseenter: () => lightItem(it, true), onmouseleave: () => lightItem(it, false) },
        h('div', { class: 'md-change-what' }, h('span', { class: 'md-kind', text: t(`moKind.${it.kind}`) }), it.where ? h('span', { class: 'md-where', text: it.where }) : null,
          h('span', { class: 'md-reading md-new' }, h('span', { class: 'md-by', text: whoHas(it.same) }), it.base ?? t('moNothing')), h('span', { class: 'note', text: '｜' }),
          h('span', { class: 'md-reading md-old' }, h('span', { class: 'md-by', text: it.who.join(', ') }), it.other ?? t('moNothing'))),
        modelWhy(s, i, [it]),
        h('div', { class: 'row md-acts' }, h('button', { class: 'btn sm md-back', disabled: busy() || !it.changes.length, text: t('moPutBack', { who: seedOf(s, i) }), onclick: () => accept(i, [it]) })))))) : null);
}

const AD = { del: 'ad-sug', add: 'ad-not', chg: 'ad-not' };
const prLink = (who) => (who?.url ? extLink(who.url, who.number ? t('moOpenPr', { n: who.number }) : t('moBranch', { name: who.branch || who.name }), { class: 'note' }) : null);

/**
 * The new version's graph in colours. A place not decided yet has every reading written, each in
 * the colour of the annotator who has it and followed by the numbers of those who do; a place
 * decided is blue where the version has it and grey where it was not taken.
 */
function colouredGraph(s, lines, items) {
  return lines.map((ln) => h('span', { class: `marked-line md-line${ln.some((x) => x.m) ? ' differs' : ''}` }, ln.map((x) => {
    if (!x.m) return x.t;
    const it = x.o && x.i?.length ? items[x.i[0]] : null;
    if (!it) return h('span', { class: x.o ? 'ad-open' : AD[x.m] || '', text: x.t });
    const reading = (names, text) => h('span', { class: `ad-open${names.length ? ` who-c${numOf(s, names[0])}` : ''}`, title: names.join(', '), 'data-place': it.place }, text, whoMarks(s, names));
    // a concept read in several ways: every reading is written, not only the one tried last
    if (x.m === 'chg' && it.kind === 'concept') return items.filter((o) => o.place === it.place).map((o) => reading(o.who, o.other));
    return reading(x.m === 'del' ? it.same : it.who, x.t);
  })));
}
/** A graph's text, a line an element, every variable a place to point at. */
const graphPart = (lines) => glossed(h('span', { class: 'md-graph-part' }, lines), false);
const plainLines = (text) => String(text || '').split('\n').map((ln) => h('span', { class: 'md-line', text: ln }));

/** The main view: the new version's sentence graph now, in colours (the document level is read in the whole document). */
function mainColumn(s, i, g, ov) {
  const only = h('input', { type: 'checkbox', class: 'md-only', checked: Boolean(ui.only) });
  only.addEventListener('change', () => { ui.only = only.checked; again(); });
  return h('section', { class: 'md-col md-new-version' },
    h('header', { class: 'row' }, h('strong', { class: 'md-main-title', text: t((s.log?.[i] || []).length ? 'moMainModel' : 'moMain') }),
      s.taken[i]?.edited ? h('span', { class: 'note', text: t('moChanged') }) : null,
      h('span', { class: 'spacer' }), ov.lines ? h('label', { class: 'note md-only-label' }, only, t('moOnlyDiff')) : null),
    h('pre', { class: `code md-text${ov.lines ? ' penman-preview' : ''}${ui.only ? ' only-diff' : ''}` }, graphPart(ov.lines ? colouredGraph(s, ov.lines, ov.items) : plainLines(g?.penman))));
}

/** What the colours and the numbers mean, in a line above the graphs. */
const legend = (s) => h('div', { class: 'note md-legend' }, s.annotators.map((a) => h('span', { class: `md-legend-who who-c${numOf(s, a.name)}` }, a.name, whoMarks(s, [a.name]), ' ')), ' · ',
  h('span', { class: 'ad-open', text: t('moLegendOpen') }), ' · ', h('span', { class: 'ad-sug', text: t('moLegendSug') }), ' · ', h('span', { class: 'ad-not', text: t('moLegendNot') }),
  ' · ', t('moPointNote'));

/** One annotator's own graph of the sentence, read beside the new version (its nodes under the version's names where they correspond). */
function annotatorColumn(s, ov, name) {
  return h('section', { class: `md-col md-other who-t${numOf(s, name)}`, 'data-who': name },
    h('header', { class: 'row' }, h('strong', { class: `md-who who-c${numOf(s, name)}` }, name, whoMarks(s, [name])), prLink(s.annotators.find((x) => x.name === name))),
    h('pre', { class: 'code md-text' }, graphPart(plainLines(ov.text[name]?.graph))));
}

/**
 * Pointing at a node in one graph shows the same node in the others: its line marked and brought
 * into view in every column, and its words marked in the sentence. A line stands for the node
 * written first in it.
 */
function showSame(cols) {
  const mark = (v) => {
    cols.querySelectorAll('.md-line.lit, .var-ref.same').forEach((x) => x.classList.remove('lit', 'same'));
    if (!v) return;
    for (const pre of cols.querySelectorAll('.md-text')) {
      const refs = [...pre.querySelectorAll(`.var-ref[data-var="${CSS.escape(v)}"]`)];
      refs.forEach((x) => x.classList.add('same'));
      // (the line that writes the node: its variable is followed by its concept)
      const def = refs.find((x) => /^\s*\//.test(x.nextSibling?.textContent || '')) || refs[0];
      const line = def?.closest('.md-line');
      if (!line) continue;
      line.classList.add('lit');
      if (pre.matches(':hover')) continue;
      const r = def.getBoundingClientRect();
      const b = pre.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) pre.scrollTop += r.top - b.top - b.height / 3;
      if (r.left < b.left || r.right > b.right) pre.scrollLeft += r.left - b.left - b.width / 3;
    }
  };
  markSame = (v) => { if (cols.isConnected) mark(v); };
  cols.addEventListener('mouseover', (e) => {
    const v = e.target.closest?.('.var-ref')?.dataset.var || e.target.closest?.('.md-line')?.querySelector('.var-ref')?.dataset.var;
    mark(v);
    if (v) lightWords([v]);
  });
  // a place to decide pointed at in the graph: its card below is brought into view and marked
  cols.addEventListener('mouseover', (e) => {
    const place = e.target.closest?.('.ad-open[data-place]')?.dataset.place;
    const lower = cols.closest('.md-main')?.querySelector('.md-lower');
    lower?.querySelectorAll('.md-change.at').forEach((x) => x.classList.remove('at'));
    const card = place && [...(lower?.querySelectorAll('.md-change[data-place]') || [])].find((x) => x.dataset.place === place);
    if (!card) return;
    card.classList.add('at');
    const r = card.getBoundingClientRect();
    const b = lower.getBoundingClientRect();
    if (r.top < b.top || r.bottom > b.bottom) lower.scrollTop += r.top - b.top - 40;
  });
  cols.addEventListener('mouseleave', () => { mark(null); lightWords([]); cols.closest('.md-main')?.querySelectorAll('.md-change.at').forEach((x) => x.classList.remove('at')); });
  return cols;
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
    tk && g?.penman ? h('details', {}, h('summary', { text: 'UMR' }), h('pre', { class: 'code md-text' }, graphPart(plainLines(g.penman)))) : null,
    tk ? h('div', { class: 'row' }, h('button', { class: 'btn sm md-edit', text: t('moEdit'), onclick: () => { toast(t('moBack')); setMode('expert'); } }),
      h('button', { class: 'btn sm ghost md-restart', disabled: busy(), title: t('moRestartTitle'), text: t('moRestart'), onclick: () => restart(S.item) })) : null);
}

/**
 * Sentence i looked at, as it is now (`g`; `keys`: its differences' keys, null when nothing
 * differs): whether the moderator changed it since it was put in, and which differences were not
 * there before they did. Those are their own decision, and are not asked about.
 */
export function noteOwn(i, g, keys) {
  const s = session();
  const mark = hash(resultText(g));
  const tk = s.taken[i];
  if (tk && tk.mark !== undefined && !tk.edited && mark !== tk.mark) update((x) => { x.taken[i].edited = true; });
  if (!keys) return;
  const known = s.known?.[i];
  const own = known && known.mark !== mark ? keys.filter((k) => !known.keys.includes(k)) : [];
  update((x) => {
    x.known = { ...(x.known || {}), [i]: { mark, keys } };
    if (own.length) x.closed = { ...(x.closed || {}), [i]: { ...Object.fromEntries(own.map((k) => [k, 'own'])), ...(x.closed?.[i] || {}) } };
  });
}

/**
 * The bar between the graphs and the places to decide: dragged, it gives one more room and the
 * other less (kept while the page is open, and in this browser); a double click puts it back.
 */
function divider(el) {
  const set = (pct) => {
    ui.split = Math.min(85, Math.max(15, pct));
    localStorage.setItem('skillparse_md_split', String(ui.split));
    const upper = el.querySelector(':scope > .md-upper');
    if (upper) upper.style.flexBasis = `${ui.split}%`;
  };
  const bar = h('div', { class: 'md-divider', title: t('moDivider'), role: 'separator', 'aria-orientation': 'horizontal' });
  bar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    const move = (m) => { const b = el.getBoundingClientRect(); set(((m.clientY - b.top) / b.height) * 100); };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', () => bar.removeEventListener('pointermove', move), { once: true });
  });
  bar.addEventListener('dblclick', () => set(56));
  return bar;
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
      noteOwn(i, g, differs ? keys : null);
    } catch (e) {
      clear(el, h('div', { class: 'err', text: e.message }));
      return;
    }
  }
  const { d, g } = ui.detail;
  const graphs = await allGraphs();
  if (S.item !== i || S.mode !== 'moderate' || ui.view !== 'sentence' || ui.detail?.key !== key) return;
  setNodes(new Map(graphs.filter(Boolean).flatMap((x) => x.nodes.map((n) => [n.var, n]))));
  // a difference only the seed has is a place decided otherwise than the seed reads it: it is not one to decide
  const base = seedOf(session(), i);
  const asked = d.items.filter((x) => x.who.some((w) => w !== base));
  closeSettled(i, asked);
  const now = session();
  const closed = closedOf(now, i);
  // the document level is read and decided with the whole document: here only how many places it has left
  const items = asked.filter((x) => !isDocument(x));
  const docLeft = byPlace(asked.filter((x) => isDocument(x) && !closed[x.key])).length;
  const away = d.items.filter((x) => !asked.includes(x) && !isDocument(x));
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
  const was = [...el.querySelectorAll(':scope > .md-upper, :scope > .md-lower, .md-cols .md-text')].map((x) => [x.scrollTop, x.scrollLeft]);
  const toWhole = () => { ui.view = 'document'; again(); };
  clear(el,
    // above: the sentence and its graphs, each scrolling by itself; below: what there is to decide
    h('div', { class: 'md-upper', style: `flex-basis:${ui.split ?? 56}%` }, agreement(now),
      h('div', { class: 'fx-title' }, h('strong', { text: t('moSentence', { n: i + 1 }) }), h('span', { class: 'note', text: `/ ${total()}` }),
        h('span', { class: info.same ? 'md-same' : 'note', text: info.same ? t('moAllSame') : !f || f.f === null ? t('moNoGraph') : t('moDiffer', { f: pct(f.f) }) })),
      sentenceLine(S.desc.doc.sents[i]?.index ?? i + 1, g?.tokens, S.desc.doc.sents[i]?.text),
      info.same ? null : legend(now),
      info.same ? null : showSame(h('div', { class: 'md-cols', style: `--annotators:${d.names.length}` }, mainColumn(now, i, g, d), d.names.map((n) => annotatorColumn(now, d, n))))),
    divider(el),
    h('div', { class: 'md-lower' },
      info.same ? null : changesBlock(now, i, items, away),
      info.same ? null : h('div', { class: `row md-doc-left${docLeft ? ' warn' : ' note'}` }, h('span', { text: t(docLeft ? 'moDocLeft' : 'moDocNone', { n: docLeft }) }),
        h('button', { class: 'btn sm md-to-whole', text: t('moWholeBtn'), onclick: toWhole })),
      info.same ? null : decisions(now, i),
      info.same ? null : reviewPoints(now, i),
      info.same || !items.length ? null : remarks(now, i, unsettled),
      result(now, i, g, info.same ? 0 : byPlace(open).length),
      h('div', { class: 'row md-nav' }, h('button', { class: 'btn', disabled: i === 0, text: t('moPrev'), onclick: () => selectItem(i - 1) }),
        h('button', { class: 'btn primary md-next', text: t('moNext'), disabled: !unsettled.some((x) => x !== i), onclick: next }))));
  [...el.querySelectorAll(':scope > .md-upper, :scope > .md-lower, .md-cols .md-text')].forEach((x, k) => { if (was[k]) [x.scrollTop, x.scrollLeft] = was[k]; });
}
