/**
 * Moderate mode: several annotators' annotations of the same file (pull requests or branches:
 * github.js), made into one version, which is merged into the base branch.
 *
 *   setup   the repository; its annotations, by the file they annotate; start on one file (setup.js)
 *   left    the base (the annotator the merged version starts as), and the sentences: the same
 *           in every annotation, done, or with differences still to decide
 *   middle  how much the annotators agree (AnCast++, run in the page's Python: bridge/iaa.py);
 *           for the sentence on screen its base with what another annotator has differently
 *           drawn on it as changes, each of which the moderator takes, leaves, or decides in
 *           words of their own (sentence.js)
 *
 * The merged version is a document of this page like any other (its sentences are put in through
 * wave 0, as generated ones are: work.js), so everything the other modes do works on it. It is
 * merged when no difference is left to decide (merge.js). What was fetched and decided is kept in
 * this browser (IndexedDB), by the document's name (state.js).
 */

import { h, clear } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, onRender, render, selectWave, selectItem } from '../../state/session.js';
import { t, getLang } from '../../i18n/index.js';
import { ui, session, keep, pct, total, baseOf, otherOf, ordered, differing, pendingAt } from './state.js';
import { reopenComparison, setBase, countPending } from './work.js';
import { setup } from './setup.js';
import { drawMain } from './sentence.js';
import { mergeDialog, unsettled } from './merge.js';
import { adjudicate } from './adjudicate.js';
import './strings.js';

function drawList(el) {
  const s = session();
  const open = differing();
  const left = unsettled();
  const done = left === null ? null : total() - left.length;
  const names = s.annotators.map((a) => a.name);
  const base = h('select', { class: 'md-base-all', title: t('moBaseTitle'), disabled: Boolean(ui.busy) || S.running > 0,
    onchange: (e) => setBase(e.target.value) }, names.map((n) => h('option', { value: n, text: n, selected: n === (s.base || names[0]) })));
  clear(el,
    h('div', { class: 'fx-progress' }, h('span', { text: done === null ? t('moCounting') : t('moProgress', { done, n: total() }) }),
      h('button', { class: 'btn sm primary md-merge', disabled: left === null || left.length > 0,
        title: left?.length ? t('moMergeLeft', { n: left.length, list: left.slice(0, 12).map((i) => i + 1).join(', ') }) : '',
        text: t('moMerge', { base: s.src.base }), onclick: mergeDialog })),
    h('label', { class: 'md-base-pick' }, h('span', { text: t('moBase') }), base),
    left?.length ? h('button', { class: 'btn sm md-auto-all', disabled: Boolean(ui.busy) || S.running > 0, title: t('moAutoTitle'),
      text: t('moAutoAll', { n: left.length }), onclick: () => adjudicate(left) }) : null,
    ui.busy ? h('div', { class: 'loading md-busy' }, h('span', { class: 'spinner sm' }), ui.busy) : null,
    s.merged ? h('div', { class: 'md-merged' }, h('a', { href: s.merged.url, target: '_blank', rel: 'noopener', text: t('moMerged', { n: s.merged.number }) })) : null,
    h('ol', { class: 'fx-sentences' }, ui.summary.sentences.map((x, i) => {
      const n = x.same ? 0 : pendingAt(i);
      const [a, b] = ordered(s, baseOf(s, i), otherOf(s, i) || baseOf(s, i));
      const f = ui.summary.pairs.find((p) => p.a === a && p.b === b)?.sentences[i]?.f;
      return h('li', { 'aria-selected': String(i === S.item), class: x.same ? 'seen' : n === 0 ? 'made' : 'new', onclick: () => selectItem(i) },
        h('span', { class: 'fx-dot', text: x.same ? '✓' : n === 0 ? '●' : '○' }),
        h('span', { class: 'fx-num', text: i + 1 }), h('span', { class: 'fx-text', text: x.text }),
        x.same ? null : h('span', { class: 'md-f', title: t('moSentF'), text: pct(f) }),
        (s.points?.[i] || []).some((p) => !p.dismissed) ? h('span', { class: 'md-flag', title: t('moReviewFlag'), text: '⚑' }) : null,
        x.same ? null : n ? h('span', { class: 'md-left-n', title: t('moLeft', { n }), text: String(n) })
          : h('span', { class: 'md-by', text: s.taken[i]?.edited ? `${baseOf(s, i)}✎` : baseOf(s, i) }));
    })),
    open.length ? null : h('div', { class: 'note md-leave', text: t('moNothingDiffers') }),
    h('div', { class: 'md-leave' }, h('button', { class: 'btn sm ghost', text: t('moLeave'), onclick: () => { ui.other = true; ui.drawn = ''; render(); } })));
}

function draw() {
  const el = document.getElementById('focus');
  if (S.mode !== 'moderate' || !S.desc) return;
  const s = session();
  if (ui.doc !== S.doc && !ui.starting) {
    Object.assign(ui, { doc: S.doc, summary: null, detail: null, shown: null, pending: null, hint: null, drawn: '', other: false, fields: null, groups: null, keyword: null, err: '' });
  }
  if (!s || ui.other || ui.starting) {
    if (el.dataset.view !== 'moderate-setup') { el.dataset.view = 'moderate-setup'; ui.drawn = ''; }
    const sig = JSON.stringify([S.doc, ui.busy, ui.err, ui.groups?.map((g) => g.sources.map((p) => p.picked)), getLang()]);
    if (sig !== ui.drawn) { ui.drawn = sig; setup(el); }
    return;
  }
  if (S.wave !== SENTENCE_WAVE) {
    if (!ui.switching) { ui.switching = true; selectWave(SENTENCE_WAVE).finally(() => { ui.switching = false; }); }
    return;
  }
  if (!ui.summary || ui.opening) {            // the page was loaded again: the comparison is made again from what was fetched
    if (!ui.opening) {
      ui.opening = reopenComparison(s).catch((e) => { ui.err = e.message; keep(null); })
        .finally(() => { ui.opening = null; ui.drawn = ''; render(); });
    }
    clear(el, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), ui.busy || t('moComparing')));
    el.dataset.view = '';
    return;
  }
  if (el.dataset.view !== 'moderate') {
    el.dataset.view = 'moderate';
    clear(el, h('nav', { class: 'fx-list md-list' }), h('div', { class: 'fx-main md-main' }));
    ui.drawn = '';
  }
  drawList(el.querySelector('.md-list'));
  const sig = JSON.stringify([S.doc, S.item, S.graphStamp, S.running > 0, ui.busy, ui.asking, s.against, Object.keys(s.remarks).length, s.taken[S.item], s.closed?.[S.item], s.log?.[S.item]?.length, s.points?.[S.item],
    ui.hint && [ui.hint.i, ui.hint.key, ui.hint.busy, Boolean(ui.hint.proposal), ui.hint.err], ui.pending?.list, getLang()]);
  if (sig !== ui.drawn || !el.querySelector('.md-main').childNodes.length) {
    ui.drawn = sig;
    drawMain(el.querySelector('.md-main'));
  }
  countPending();
}

onRender(draw, { mode: 'moderate' });
