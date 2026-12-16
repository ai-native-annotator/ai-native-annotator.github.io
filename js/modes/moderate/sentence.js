/**
 * Moderate mode, one sentence: its base (the annotator the merged version's sentence started as),
 * and what another annotator has differently, as changes of it.
 *
 *   left    the sentence as the merged version has it now, with the changes still open drawn on
 *           it in colour, as a proposed change is drawn anywhere in the page
 *   right   the other annotator's own annotation, to read beside it; it can be made the base
 *   below   the changes, one by one: taken (the other's change is applied), left (the base stays),
 *           or decided in the moderator's own words (a model is told what the moderator wants and
 *           proposes the change, which is applied when the moderator agrees)
 *
 * The changes come from the page's Python (bridge/iaa.py `changes`), worked out against the merged
 * version as it is now: one that was taken is gone, and what the moderator changed by hand in the
 * expert mode is compared like the rest. A sentence is done when no change is open.
 */

import { h, clear, toast } from '../../infra/dom.js';
import { S, render, selectItem, sentenceGraph } from '../../state/session.js';
import { runPanel, applyPanel } from '../../state/panel.js';
import { py } from '../../infra/py.js';
import { changeLine } from '../../components/change-line.js';
import { setMode } from '../../state/modes.js';
import { t } from '../../i18n/index.js';
import { ui, session, update, SCORES, COMPARE, CHANGE, pct, total, hash, resultText, baseOf, othersOf, otherOf, closedOf, ordered, differing, pendingAt } from './state.js';
import { take } from './work.js';
import { adjudicate, reviewAgain, dismiss } from './adjudicate.js';

const busy = () => Boolean(ui.busy) || S.running > 0 || ui.asking !== null || Boolean(ui.hint?.busy);
const again = () => { ui.drawn = ''; render(); };

// ------------------------------------------------------------------ deciding

/** The other's changes taken: applied to the merged version's sentence, whose steps follow. */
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

/** The differences left as the base has them. */
function refuse(i, items) {
  update((s) => { s.closed = s.closed || {}; s.closed[i] = { ...(s.closed[i] || {}), ...Object.fromEntries(items.map((x) => [x.key, 'refused'])) }; });
  again();
}

/** A decision taken back: the difference is open again. */
function reopen(i, key) {
  update((s) => { if (s.closed?.[i]) delete s.closed[i][key]; });
  again();
}

/** What the model that words a decision is told about the difference, before the moderator's own words. */
const about = (it, other) => `Two annotators annotated this sentence differently in one place (${it.kind}${it.where ? `: ${it.where}` : ''}). `
  + `The graph as it is now has: ${it.base ?? 'nothing there'}. Annotator ${other} has: ${it.other ?? 'nothing there'}. `
  + 'The adjudicator decides this one place as follows; change only what that takes, and nothing else of the sentence:';

/** The moderator's own words about a difference go to the model, which proposes the change. */
async function askOwn(i, it, other, text) {
  if (!text || busy()) return;
  ui.hint = { i, key: it.key, text, busy: true, proposal: null, err: '' };
  again();
  try {
    const r = await runPanel(CHANGE, i, `${about(it, other)}\n${text}`);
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
  const where = (c) => { const n = Number(c.sentence); return Number.isInteger(n) && n >= 1 && n <= total() ? n - 1 : i; };
  let failed = null;
  try {
    for (const k of [...new Set(p.changes.map(where))].sort((a, b) => a - b)) {
      const r = await applyPanel(CHANGE, k, p.changes.filter((c) => where(c) === k));
      failed = failed || r.applied.find((a) => !a.ok);
    }
  } catch (e) {
    failed = { why: e.message };
  }
  if (failed) toast(t('fxCannot', { why: failed.why }), 8000);
  else update((s) => { s.closed = s.closed || {}; s.closed[i] = { ...(s.closed[i] || {}), [it.key]: 'own' }; });
  ui.hint = failed ? { ...ui.hint, busy: false } : null;
  again();
}

/** The box where a difference is decided in the moderator's own words, and what the model proposes for them. */
function ownBox(i, it, other, hint) {
  const input = h('input', { type: 'text', class: 'md-own-text', value: hint.text || '', placeholder: t('moOwnPlaceholder'), disabled: hint.busy });
  input.addEventListener('input', () => { hint.text = input.value; });
  input.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') { ui.hint = null; again(); }
    if (e.key === 'Enter') { e.preventDefault(); askOwn(i, it, other, input.value.trim()); }
  });
  const p = hint.proposal;
  setTimeout(() => { if (input.isConnected && !hint.busy && !p) input.focus(); });
  return h('div', { class: 'md-own-box' },
    h('div', { class: 'row' }, input,
      h('button', { class: 'btn sm md-own-ask', disabled: hint.busy, text: t('moOwnAsk'), onclick: () => askOwn(i, it, other, input.value.trim()) }),
      h('button', { class: 'btn sm ghost', disabled: hint.busy, text: t('cancel'), onclick: () => { ui.hint = null; again(); } })),
    hint.busy ? h('div', { class: 'loading' }, h('span', { class: 'spinner sm' }), t('fxThinking')) : null,
    hint.err ? h('div', { class: 'err', text: hint.err }) : null,
    p ? h('div', { class: 'md-own-proposal' },
      h('div', { text: p.summary || (p.changes.length ? '' : t('fxNoChanges')) }),
      p.changes.length ? h('div', { class: 'change-list' }, p.changes.map((c) => h('div', { class: 'change-item' },
        h('span', { class: 'change-op', text: changeLine(c) }), c.reason ? h('div', { class: 'note', text: c.reason }) : null))) : null,
      p.changes.length ? h('div', { class: 'row' },
        h('button', { class: 'btn sm primary md-own-apply', disabled: hint.busy, text: t('moOwnApply', { n: p.changes.length }), onclick: () => applyOwn(i, it) })) : null) : null);
}

// ------------------------------------------------------------------ what is shown

/** One difference: what the base has and what the other has, the change that takes the other's, and the three ways to decide it. */
function changeItem(s, i, it, other) {
  const how = closedOf(s, i)[it.key];
  const hint = ui.hint?.i === i && ui.hint.key === it.key ? ui.hint : null;
  const note = s.notes?.[i]?.[it.key];
  const side = (x) => h('span', { class: x === null || x === undefined ? 'note' : '', text: x ?? t('moNothing') });
  return h('li', { class: `md-change${how ? ' closed' : ''}`, 'data-kind': it.kind },
    h('div', { class: 'md-change-what' }, h('span', { class: 'md-kind', text: t(`moKind.${it.kind}`) }),
      it.where ? h('span', { class: 'md-where', text: it.where }) : null,
      h('span', { class: 'md-old' }, side(it.base)), h('span', { class: 'note', text: '→' }), h('span', { class: 'md-new' }, side(it.other))),
    it.changes.length ? h('div', { class: 'change-list md-ops' }, it.changes.map((c) => h('div', { class: 'change-op note', text: changeLine(c) }))) : null,
    it.why ? h('div', { class: 'warn md-why', text: t('moByHand', { why: it.why }) }) : null,
    it.problem && !how ? h('div', { class: 'warn md-why', text: t('fxCannot', { why: it.problem }) }) : null,
    note && !how ? h('div', { class: 'warn md-why md-model-note', text: t(note.how === 'failed' ? 'moModelFailed' : 'moModelNeither', { why: note.why, should: note.should || '–' }) }) : null,
    how ? h('div', { class: 'row' }, h('span', { class: 'md-how', text: t(how === 'own' ? 'moOwn' : how === 'model' ? 'moByModel' : 'moRefused') }),
      h('button', { class: 'btn sm link md-reopen', text: t('moReopen'), onclick: () => reopen(i, it.key) }))
      : h('div', { class: 'row md-acts' },
        h('button', { class: 'btn sm primary md-accept', disabled: busy() || !it.changes.length, text: t('moAccept', { who: other }), onclick: () => accept(i, [it]) }),
        h('button', { class: 'btn sm md-refuse', disabled: busy(), text: t('moRefuse'), onclick: () => refuse(i, [it]) }),
        h('button', { class: 'btn sm md-own', disabled: busy(), text: t('moOwnWords'), onclick: () => { ui.hint = { i, key: it.key, text: '', busy: false, proposal: null, err: '' }; again(); } })),
    hint ? ownBox(i, it, other, hint) : null);
}

/** The other's changes: those still open (taken or left all at once, if one likes), then those decided. */
function changesBlock(s, i, d, other) {
  const closed = closedOf(s, i);
  const open = d.items.filter((x) => !closed[x.key]);
  const done = d.items.filter((x) => closed[x.key]);
  const taking = open.filter((x) => x.changes.length);
  return h('section', { class: 'md-changes' },
    h('div', { class: 'row md-changes-head' },
      h('h4', { class: 'fx-h', text: t('moChanges', { who: other, n: open.length }) }),
      h('span', { class: 'spacer' }),
      open.some((x) => x.changes.length) ? h('button', { class: 'btn sm primary md-auto', disabled: busy(), title: t('moAutoTitle'), text: t('moAuto'), onclick: () => adjudicate([i]) }) : null,
      open.length > 1 ? h('button', { class: 'btn sm md-accept-all', disabled: busy() || !taking.length, text: t('moAcceptAll', { n: taking.length }), onclick: () => accept(i, taking) }) : null,
      open.length > 1 ? h('button', { class: 'btn sm md-refuse-all', disabled: busy(), text: t('moRefuseAll'), onclick: () => refuse(i, open) }) : null),
    open.length ? h('ul', { class: 'md-change-list' }, open.map((it) => changeItem(s, i, it, other)))
      : h('div', { class: 'md-same md-done', text: t(d.items.length ? 'moAllDecided' : 'moNoDifferences') }),
    done.length ? h('details', { class: 'md-closed', open: done.length < 4 }, h('summary', { text: t('moDecided', { n: done.length }) }),
      h('ul', { class: 'md-change-list' }, done.map((it) => changeItem(s, i, it, other)))) : null);
}

const marked = (list) => list.map((ln) => h('span', { class: 'md-line' }, ln.map((x) => (x.m ? h('span', { class: `mk-${x.m}`, text: x.t }) : x.t))));

/** The base: the merged version's sentence now, with the changes still open drawn on it in colour. */
function baseColumn(s, i, g, pv, other, open) {
  const base = baseOf(s, i);
  const who = s.annotators.find((x) => x.name === base);
  const text = pv ? [marked(pv.lines), '\n', pv.doc_lines ? marked(pv.doc_lines) : h('span', { class: 'md-line', text: g?.document || '' })]
    : `${g?.penman || ''}\n\n${g?.document || ''}`;
  return h('section', { class: 'md-col md-base' },
    h('header', { class: 'row' }, h('span', { class: 'badge md-base-badge', text: t('moBase') }), h('strong', { class: 'md-who', text: base }),
      who?.url ? h('a', { href: who.url, target: '_blank', rel: 'noopener', class: 'note', text: who.number ? t('moOpenPr', { n: who.number }) : t('moBranch', { name: who.branch || who.name }) }) : null,
      s.taken[i]?.edited ? h('span', { class: 'note', text: t('moChanged') }) : null),
    h('pre', { class: `code md-text${pv ? ' penman-preview' : ''}` }, text),
    open ? h('div', { class: 'note md-legend' }, h('span', { class: 'mk-add', text: t('moLegendAdd', { who: other }) }), ' · ',
      h('span', { class: 'mk-del', text: t('moLegendDel', { who: other }) }), ' · ', h('span', { class: 'mk-chg', text: t('moLegendChg') })) : null);
}

/** The other annotator's own annotation, read beside the base (its paired nodes under the base's names). */
function otherColumn(s, i, d, other) {
  const who = s.annotators.find((x) => x.name === other);
  const others = othersOf(s, i);
  const pick = others.length > 1 ? h('select', { class: 'md-against', onchange: (e) => { update((x) => { x.against = e.target.value; }); ui.detail = null; again(); } },
    others.map((n) => h('option', { value: n, text: n, selected: n === other }))) : h('strong', { class: 'md-who', text: other });
  return h('section', { class: 'md-col md-other' },
    h('header', { class: 'row' }, pick,
      who?.url ? h('a', { href: who.url, target: '_blank', rel: 'noopener', class: 'note', text: who.number ? t('moOpenPr', { n: who.number }) : t('moBranch', { name: who.branch || who.name }) }) : null,
      h('span', { class: 'spacer' }),
      h('button', { class: 'btn sm md-use', disabled: busy() || !ui.summary.sentences[i].has[other], title: t('moUseTitle'), text: t('moUse', { who: other }), onclick: () => take(i, other) })),
    h('pre', { class: 'code md-text', text: `${d.text.graph}\n\n${d.text.document}` }));
}

// ------------------------------------------------------------------ what a model adjudicating decided, and what it still doubts

/** The model's decisions for the sentence, stage by stage: what the place had, what was chosen, and why. */
function decisions(s, i) {
  const log = s.log?.[i] || [];
  if (!log.length) return null;
  const chosen = (e) => (e.how === 'taken' ? `${e.choice}: ${e.options.find((o) => o.who.includes(e.choice))?.value ?? t('moNothing')}`
    : e.how === 'kept' ? `${t('moKept')}: ${e.current ?? t('moNothing')}` : t(`moHow.${e.how}`));
  return h('details', { class: 'md-log', open: log.length < 6 }, h('summary', { text: t('moLog', { n: log.length, model: log[log.length - 1].model || '' }) }),
    h('table', { class: 'legend md-table' }, h('thead', {}, h('tr', {}, [t('moLogStage'), t('moLogWhere'), t('moLogOptions'), t('moLogChoice'), t('moLogWhy')].map((x) => h('th', { text: x })))),
      h('tbody', {}, log.map((e) => h('tr', { class: `md-log-${e.how}` },
        h('td', { class: 'note', text: t(`moStage.${e.stage}`) }), h('td', { text: e.where || t(`moKind.${e.kind}`) }),
        h('td', { class: 'note', text: [`${t('moCurrent')}: ${e.current ?? t('moNothing')}`, ...e.options.map((o) => `${o.who.join(', ')}: ${o.value ?? t('moNothing')}`)].join(' · ') }),
        h('td', { class: 'md-log-choice', text: chosen(e) }), h('td', { class: 'note', text: `${e.why}${e.should ? ` → ${e.should}` : ''}` }))))));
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
    const [a, b] = ordered(s, baseOf(s, i), otherOf(s, i));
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
  const [a, b] = ordered(s, baseOf(s, i), otherOf(s, i));
  const r = s.remarks[remarkKey(i, a, b)];
  const buttons = h('div', { class: 'row' },
    h('button', { class: 'btn sm md-ask', disabled: busy(), text: t('moAsk'), onclick: () => ask([i]) }),
    open.length > 1 ? h('button', { class: 'btn sm md-ask-all', disabled: busy(), text: t('moAskAll', { n: open.length }), onclick: () => ask(open) }) : null,
    ui.asking !== null ? h('span', { class: 'loading' }, h('span', { class: 'spinner sm' }), t('moAsking', { n: ui.asking + 1 })) : null);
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
  const [a, b] = ordered(s, baseOf(s, S.item), otherOf(s, S.item));
  return h('details', { class: 'md-agreement', open: !ui.folded }, h('summary', { text: t('moAgreement', { n: ui.summary.count }), onclick: () => { ui.folded = !ui.folded; } }),
    h('table', { class: 'legend md-table', title: t('moAncast') }, h('thead', {}, h('tr', {}, h('th', {}), SCORES.map((k) => h('th', { text: t(`mo${k[0].toUpperCase()}${k.slice(1)}`) })), h('th', { text: t('moSame') }))),
      h('tbody', {}, ui.summary.pairs.map((p) => h('tr', { class: names.length > 2 && p.a === a && p.b === b ? 'on' : '' },
        h('td', { text: `${p.a} · ${p.b}` }), SCORES.map((k) => h('td', { text: pct(p[k]) })), h('td', { text: `${p.same}/${ui.summary.count}` }))))),
    h('div', { class: 'note', text: t('moAncast') }));
}

/** The merged version's sentence: whose it started as, and the way to change it by hand. */
function result(s, i, g, left) {
  const tk = s.taken[i];
  const label = !tk ? t('moNoBase') : t(tk.edited ? 'moEdited' : 'moFrom', { who: tk.from });
  return h('section', { class: 'md-result' }, h('h4', { class: 'fx-h', text: t('moResult') }),
    h('div', { class: left ? 'warn' : 'md-decided', text: `${label} · ${left ? t('moLeft', { n: left }) : t('moNoneLeft')}` }),
    tk && g?.penman ? h('details', {}, h('summary', { text: 'UMR' }), h('pre', { class: 'code md-text', text: `${g.penman}\n\n${g.document || ''}` })) : null,
    tk ? h('div', { class: 'row' }, h('button', { class: 'btn sm md-edit', text: t('moEdit'), onclick: () => { toast(t('moBack')); setMode('expert'); } })) : null);
}

export async function drawMain(el) {
  const s = session();
  const i = S.item;
  const info = ui.summary.sentences[i];
  const other = otherOf(s, i);
  const key = `${S.doc}|${i}|${baseOf(s, i)}|${other}|${S.graphStamp}`;
  if (ui.detail?.key !== key) {
    try {
      const differs = !info.same && Boolean(other);
      const [d, g, keys] = await Promise.all([differs ? py('iaa_changes', { i, other }) : { items: [], text: { graph: '', document: '' } },
        sentenceGraph(i).catch(() => null), differs ? py('iaa_keys', { i, base: baseOf(s, i) }) : []]);
      if (S.item !== i || S.mode !== 'moderate') return;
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
  const now = session();
  const closed = closedOf(now, i);
  const open = d.items.filter((x) => !closed[x.key]);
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
  const [a, b] = ordered(now, baseOf(now, i), other || baseOf(now, i));
  const f = ui.summary.pairs.find((p) => p.a === a && p.b === b)?.sentences[i];
  const was = el.scrollTop;
  clear(el, agreement(now),
    h('div', { class: 'fx-title' }, h('strong', { text: t('moSentence', { n: i + 1 }) }), h('span', { class: 'note', text: `/ ${total()}` })),
    h('div', { class: 'fx-sentence', text: S.desc.doc.sents[i]?.text || '' }),
    h('div', { class: info.same ? 'md-same' : 'note', text: info.same ? t('moAllSame') : !f || f.f === null ? t('moNoGraph') : t('moDiffer', { f: pct(f.f) }) }),
    info.same ? null : h('div', { class: 'md-cols' }, baseColumn(now, i, g, pv, other, open.length), otherColumn(now, i, d, other)),
    info.same ? null : changesBlock(now, i, d, other),
    info.same ? null : decisions(now, i),
    info.same ? null : reviewPoints(now, i),
    info.same || !d.items.length ? null : remarks(now, i, unsettled),
    result(now, i, g, info.same ? 0 : open.length),
    h('div', { class: 'row md-nav' }, h('button', { class: 'btn', disabled: i === 0, text: t('moPrev'), onclick: () => selectItem(i - 1) }),
      h('button', { class: 'btn primary md-next', text: t('moNext'), disabled: !unsettled.some((x) => x !== i), onclick: next })));
  el.scrollTop = was;
}
