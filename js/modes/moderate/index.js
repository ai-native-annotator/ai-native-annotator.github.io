/**
 * Adjudicate mode ("moderate" in the code): two or more annotators' annotations of the same file
 * (pull requests or branches of a repository: services/github.js; or .umr files of this computer)
 * made into one version, which is merged into the base branch like a branch of its own.
 *
 *   setup    where the annotations come from; start on one file (setup.js)
 *   left     the sentences, each with how many points are still to decide; the base (the
 *            annotator the merged version starts as); the model's pass over every sentence; the
 *            modes a point is settled in, each with its colour; the final document
 *   middle   the sentence on screen in columns side by side: each annotator's annotation (a
 *            column that folds), then the suggested annotation, which is the merged version's
 *            sentence and is changed as in the expert mode (sentence.js); or the final document:
 *            every sentence as it is now (document.js)
 *   right    the points of the sentence, each explained: what every annotator has there, how it
 *            was settled and why (points.js); under them the expert mode's chat, which changes
 *            the suggested annotation in the adjudicator's own words (components/change-chat.js)
 *
 * A point is a place where the annotators do not all have what the merged version has (bridge
 * iaa.py: AnCast++ pairs the nodes). A strong model (the role "adjudicate") decides every point of
 * a sentence: whose reading the merged version takes, or that none is right, or that either is
 * fine (skills/shared/adjudicate). Its decisions are applied at once and can each be changed.
 *
 * The merged version is a document of this page like any other (its sentences are put in through
 * wave 0, as generated ones are: work.js), so everything the other modes do works on it. It is
 * merged when no point is left to decide (merge.js). What was fetched and decided is kept in this
 * browser (IndexedDB), by the document's name (state.js).
 */

import { h, clear } from '../../infra/dom.js';
import { S, SENTENCE_WAVE, onRender, render, selectWave } from '../../state/session.js';
import { currentChoice } from '../../services/models/index.js';
import { freeKey } from '../../state/modes.js';
import { t, getLang } from '../../i18n/index.js';
import { ui, session, keep, total, names, differing, openAt, pointsAt, standing, modeOf, tally } from './state.js';
import { go, chat, reopenComparison, setBase, countPoints, adjudicateAll, waiting } from './work.js';
import { setup } from './setup.js';
import { loadDetail, drawSentence, modesOf } from './sentence.js';
import { drawPoints } from './points.js';
import { drawDocument, legend } from './document.js';
import { linkPoints } from './marks.js';
import { mergeDialog, unsettled } from './merge.js';
import './strings.js';

function showDocument(on) {
  ui.view = on ? 'document' : 'sentence';
  if (S.preview) S.preview = null;
  chat.state.previewed = '';
  ui.drawn = '';
  render();
}

function drawList(el) {
  const s = session();
  const left = unsettled();
  const done = left === null ? null : total() - left.length;
  const busy = Boolean(ui.busy) || S.running > 0;
  const todo = left === null ? [] : waiting(s);
  const model = currentChoice('adjudicate');
  const base = h('select', { class: 'md-base-all', title: t('moBaseTitle'), disabled: busy,
    onchange: (e) => setBase(e.target.value) }, names(s).map((n) => h('option', { value: n, text: n, selected: n === (s.base || names(s)[0]) })));
  const was = el.scrollTop;
  clear(el,
    h('div', { class: 'fx-progress' }, h('span', { text: done === null ? t('moCounting') : t('moProgress', { done, n: total() }) }),
      h('button', { class: 'btn sm primary md-merge', disabled: left === null || left.length > 0,
        title: left?.length ? t('moMergeLeft', { n: left.length, list: left.slice(0, 12).map((i) => i + 1).join(', ') }) : '',
        text: t('moMerge', { base: s.src?.base || 'GitHub' }), onclick: mergeDialog })),
    h('label', { class: 'md-base-pick' }, h('span', { text: t('moBase') }), base),
    h('div', { class: 'md-tools' },
      h('button', { class: 'btn sm primary md-ask-all', disabled: busy || !todo.length, title: t('moAskTitle', { model: model?.label || '' }),
        text: t('moAskAll', { n: todo.length }), onclick: adjudicateAll }),
      h('button', { class: 'btn sm fx-whole md-whole', 'aria-pressed': String(ui.view === 'document'), title: t('moFinalNote'), text: t('moFinal'),
        onclick: () => showDocument(ui.view !== 'document') })),
    legend(ui.overview?.list ? tally(s) : null),
    s.merged ? h('div', { class: 'md-merged' }, h('a', { href: s.merged.url, target: '_blank', rel: 'noopener', text: t('moMerged', { n: s.merged.number }) })) : null,
    h('ol', { class: 'fx-sentences' }, ui.summary.sentences.map((x, i) => {
      const points = pointsAt(i);
      const n = openAt(i, s);
      // the modes its points were settled in, one dot each (the list says at a glance what kind of sentence it is)
      const dots = (points || []).map((p) => modeOf(p, standing(s, i, p))).filter((m) => m !== 'open');
      return h('li', { 'aria-selected': String(i === S.item && ui.view === 'sentence'), class: !points?.length ? 'seen' : n === 0 ? 'made' : 'new', onclick: () => go(i) },
        ui.asking.has(i) ? h('span', { class: 'spinner sm' }) : h('span', { class: 'fx-dot', text: !points?.length ? '✓' : n === 0 ? '●' : '○' }),
        h('span', { class: 'fx-num', text: i + 1 }), h('span', { class: 'fx-text', text: x.text }),
        dots.length ? h('span', { class: 'md-dots' }, [...new Set(dots)].map((m) => h('i', { class: `m-${m}`, title: `${t(`moMode.${m}`)} ${dots.filter((d) => d === m).length}` }))) : null,
        n ? h('span', { class: 'md-left-n', title: t('moLeft', { n }), text: String(n) }) : null,
        ui.failed[i] ? h('span', { class: 'err', title: ui.failed[i], text: '!' }) : null);
    })),
    differing().length ? null : h('div', { class: 'note md-leave', text: t('moNothingDiffers') }),
    h('div', { class: 'md-leave' }, h('button', { class: 'btn sm ghost', text: t('moLeave'), onclick: () => { ui.other = true; ui.drawn = ''; render(); } })));
  el.scrollTop = was;
}

function skeleton(el) {
  const main = h('div', { class: 'fx-main md-main' });
  const points = h('div', { class: 'md-points' });
  clear(el, h('nav', { class: 'fx-list md-list' }), main, h('aside', { class: 'md-side' }, points, chat.skeleton()));
  // pointing at a point anywhere (a column, the draft, its explanation) shows it everywhere
  linkPoints(el, [main, points]);
  // the graph's own buttons (fit to width) draw the middle again
  main.addEventListener('click', (e) => { if (e.target.closest('.graph-tools')) ui.drawn = ''; }, true);
}

function draw() {
  const el = document.getElementById('focus');
  if (S.mode !== 'moderate' || !S.desc) return;
  const s = session();
  if (ui.doc !== S.doc && !ui.starting) {
    Object.assign(ui, { doc: S.doc, view: 'sentence', summary: null, detail: null, overview: null, whole: null, drawn: '', other: false, fields: null, groups: null, keyword: null, err: '', failed: {} });
    chat.reset();
  }
  if (!s || ui.other || ui.starting) {
    if (el.dataset.view !== 'moderate-setup') { el.dataset.view = 'moderate-setup'; ui.drawn = ''; }
    const sig = JSON.stringify([S.doc, ui.busy, ui.err, ui.groups?.map((g) => g.sources.map((p) => p.picked)), ui.local.map((f) => f.file), getLang()]);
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
    skeleton(el);
    ui.drawn = '';
  }
  countPoints();
  drawList(el.querySelector('.md-list'));
  chat.draw(el.querySelector('.fx-chat'));
  const main = el.querySelector('.md-main');
  const side = el.querySelector('.md-points');
  el.classList.toggle('whole', ui.view === 'document');
  // the middle and the points are drawn again only when what they show changed: what is open or scrolled stays
  const sig = JSON.stringify([S.doc, ui.view, S.item, S.graphStamp, S.preview?.stamp, S.running > 0, ui.busy, [...ui.folded], s.decisions?.[S.item], s.verdicts?.[S.item],
    ui.asking.get(S.item), ui.failed[S.item], ui.overview?.key, ui.view === 'document' ? s.decisions : 0, getLang()]);
  // a change proposed in the chat is tried on the sentence on screen and drawn on it
  if (ui.view === 'sentence' && ui.detail?.g?.penman && ui.detail.i === S.item) chat.preview();
  if (sig === ui.drawn && main.childNodes.length) return;
  if (ui.view === 'document') {
    ui.drawn = sig;
    drawDocument(main);
    return;
  }
  const key = `${S.doc}|${S.item}|${S.graphStamp}`;
  if (ui.detail?.key !== key) {               // fetched first; what is on screen stays until then
    if (!main.childNodes.length) clear(main, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), '…'));
    loadDetail().then((d) => { if (d) render(); });
    return;
  }
  ui.drawn = sig;
  drawSentence(main, ui.detail);
  drawPoints(side, ui.detail, modesOf(s, ui.detail));
}

onRender(draw, { mode: 'moderate' });

// Enter applies the chat's proposal on screen (as in the expert mode)
document.addEventListener('keydown', (e) => {
  if (S.mode !== 'moderate' || e.key !== 'Enter' || e.shiftKey || !freeKey(e) || S.running > 0) return;
  if (!chat.state.proposal?.picked.some(Boolean)) return;
  e.preventDefault();
  chat.apply();
});
