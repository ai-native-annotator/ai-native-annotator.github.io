/**
 * Moderate mode: several annotators' annotations of the same file (pull requests or branches:
 * github.js), made into one version, which is merged into the base branch.
 *
 *   setup   the repository; its annotations, by the file they annotate; start on one file (setup.js)
 *   left    the sentences: the same
 *           in every annotation, done, or with differences still to decide
 *           above them, "Whole document": the text with all its document-level annotation (document.js)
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

import { h, clear, loading, extLink } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, onRender, selectItem, useSentenceWave } from '../../state/session.js';
import { t, getLang } from '../../i18n/index.js';
import { ui, session, keep, pct, total, seedOf, otherOf, ordered, differing, pendingAt, again } from './state.js';
import { reopenComparison, countPending } from './work.js';
import { setup } from './setup.js';
import { drawMain } from './sentence.js';
import { drawDocument } from './document.js';
import { mergeDialog, unsettled } from './merge.js';
import { adjudicate } from './adjudicate.js';
import './strings.js';

function drawList(el) {
  const s = session();
  const open = differing();
  const left = unsettled();
  const done = left === null ? null : total() - left.length;
  clear(el,
    h('div', { class: 'fx-progress' }, h('span', { text: done === null ? t('moCounting') : t('moProgress', { done, n: total() }) }),
      h('button', { class: 'btn sm primary md-merge', disabled: left === null || left.length > 0,
        title: left?.length ? t('moMergeLeft', { n: left.length, list: left.slice(0, 12).map((i) => i + 1).join(', ') }) : '',
        text: t('moMerge', { base: s.src.base }), onclick: mergeDialog })),
    left?.length ? h('button', { class: 'btn sm md-auto-all', disabled: Boolean(ui.busy) || S.running > 0, title: t('moAutoTitle'),
      text: t('moAutoAll', { n: left.length }), onclick: () => adjudicate(left) }) : null,
    ui.busy ? h('div', { class: 'loading md-busy' }, h('span', { class: 'spinner sm' }), ui.busy) : null,
    s.merged ? h('div', { class: 'md-merged' }, extLink(s.merged.url, t('moMerged', { n: s.merged.number }))) : null,
    h('button', { class: 'btn sm fx-whole md-whole', 'aria-pressed': String(ui.view === 'document'), title: t('moWholeTitle'), text: t('moWholeBtn'),
      onclick: () => { ui.view = ui.view === 'document' ? 'sentence' : 'document'; again(); } }),
    h('ol', { class: 'fx-sentences' }, ui.summary.sentences.map((x, i) => {
      const n = x.same ? 0 : pendingAt(i);
      const [a, b] = ordered(s, seedOf(s, i), otherOf(s, i) || seedOf(s, i));
      const f = ui.summary.pairs.find((p) => p.a === a && p.b === b)?.sentences[i]?.f;
      return h('li', { 'aria-selected': String(i === S.item && ui.view === 'sentence'), class: x.same ? 'seen' : n === 0 ? 'made' : 'new', onclick: () => { ui.view = 'sentence'; selectItem(i); again(); } },
        h('span', { class: 'fx-dot', text: x.same ? '✓' : n === 0 ? '●' : '○' }),
        h('span', { class: 'fx-num', text: i + 1 }), h('span', { class: 'fx-text', text: x.text }),
        x.same ? null : h('span', { class: 'md-f', title: t('moSentF'), text: pct(f) }),
        (s.points?.[i] || []).some((p) => !p.dismissed) ? h('span', { class: 'md-flag', title: t('moReviewFlag'), text: '⚑' }) : null,
        x.same ? null : n ? h('span', { class: 'md-left-n', title: t('moLeft', { n }), text: String(n) })
          : s.taken[i]?.edited ? h('span', { class: 'md-by', title: t('moChanged'), text: '✎' }) : null);
    })),
    open.length ? null : h('div', { class: 'note md-leave', text: t('moNothingDiffers') }),
    h('div', { class: 'md-leave' }, h('button', { class: 'btn sm ghost', text: t('moLeave'), onclick: () => { ui.other = true; again(); } })));
}

function draw() {
  const el = document.getElementById('focus');
  if (S.mode !== 'moderate' || !S.desc) return;
  const s = session();
  if (ui.doc !== S.doc && !ui.starting) {
    Object.assign(ui, { doc: S.doc, summary: null, detail: null, shown: null, pending: null, hint: null, drawn: '', other: false, view: 'sentence', whole: null, graphs: null, fields: null, groups: null, keyword: null, err: '' });
  }
  if (!s || ui.other || ui.starting) {
    if (el.dataset.view !== 'moderate-setup') { el.dataset.view = 'moderate-setup'; ui.drawn = ''; }
    const sig = JSON.stringify([S.doc, ui.busy, ui.err, ui.groups?.map((g) => g.sources.map((p) => p.picked)), getLang()]);
    if (sig !== ui.drawn) { ui.drawn = sig; setup(el); }
    return;
  }
  if (S.wave !== SENTENCE_WAVE) {
    useSentenceWave();
    return;
  }
  if (!ui.summary || ui.opening) {            // the page was loaded again: the comparison is made again from what was fetched
    if (!ui.opening) {
      ui.opening = reopenComparison(s).catch((e) => { ui.err = e.message; keep(null); })
        .finally(() => { ui.opening = null; again(); });
    }
    clear(el, loading(ui.busy || t('moComparing')));
    el.dataset.view = '';
    return;
  }
  if (el.dataset.view !== 'moderate') {
    el.dataset.view = 'moderate';
    clear(el, h('nav', { class: 'fx-list md-list' }), h('div', { class: 'fx-main md-main' }));
    ui.drawn = '';
  }
  drawList(el.querySelector('.md-list'));
  const main = el.querySelector('.md-main');
  main.classList.toggle('whole', ui.view === 'document');
  main.classList.toggle('split', ui.view !== 'document');
  if (ui.view === 'document') {
    const sig = JSON.stringify(['document', S.doc, S.graphStamp, S.running > 0, ui.busy, s.closed, s.settled, s.taken, s.notes,
      ui.hint && [ui.hint.i, ui.hint.key, ui.hint.busy, Boolean(ui.hint.proposal), ui.hint.err], getLang()]);
    if (sig !== ui.drawn || !main.childNodes.length) { ui.drawn = sig; drawDocument(main); }
    countPending();
    return;
  }
  const sig = JSON.stringify([S.doc, S.item, S.graphStamp, S.running > 0, ui.busy, ui.asking, s.against, Object.keys(s.remarks).length, s.taken[S.item], s.closed?.[S.item], s.log?.[S.item]?.length, s.points?.[S.item],
    ui.hint && [ui.hint.i, ui.hint.key, ui.hint.busy, Boolean(ui.hint.proposal), ui.hint.err], ui.pending?.list, getLang()]);
  if (sig !== ui.drawn || !el.querySelector('.md-main').childNodes.length) {
    ui.drawn = sig;
    drawMain(el.querySelector('.md-main'));
  }
  countPending();
}

onRender(draw, { mode: 'moderate' });
