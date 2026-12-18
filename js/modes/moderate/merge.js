/** Moderate mode: the merged version written to the repository, once nothing is left to decide. */

import { h, clear, openModal, closeModal, extLink } from '../../infra/dom.js';
import { S, assembled } from '../../state/session.js';
import { umrPath, mergeModerated } from '../../services/github.js';
import { t } from '../../i18n/index.js';
import { ui, session, update, SCORES, pct, differing, pendingAt, again } from './state.js';

/** The sentences that still have a difference to decide (null: not counted yet). */
export function unsettled() {
  if (!ui.pending?.list) return null;
  return differing().filter((i) => pendingAt(i) > 0);
}

/** What the merge's pull request says: what was compared, how much it agrees, whose each sentence is, what was decided. */
function mergeBody(s) {
  const lines = [`Adjudicated UMR annotation of \`${umrPath(s.src.path)}\`, made with the SkillParse workbench (Moderate mode).`, '',
    '### Annotations compared', '', ...s.annotators.map((a) => `- ${a.name}: ${a.number ? `#${a.number}` : `branch \`${a.branch}\``} (${a.sha.slice(0, 7)})`), '',
    '### Agreement (AnCast++ F)', '', '| Pair | Sentence | Modal | Temporal | Coreference | Comprehensive | Identical sentences |', '|---|---|---|---|---|---|---|',
    ...ui.summary.pairs.map((p) => `| ${p.a} · ${p.b} | ${SCORES.map((k) => pct(p[k])).join(' | ')} | ${p.same}/${ui.summary.count} |`), '',
    '### Decisions', ''];
  const differed = [];
  const changed = [];
  let agreed = 0;
  for (let i = 0; i < ui.summary.count; i++) {
    const tk = s.taken[i];
    if (tk?.agreed) agreed++;
    else {
      differed.push(i + 1);
      if (tk?.edited) changed.push(i + 1);
    }
  }
  lines.push(`- identical in all annotations: ${agreed} sentences`);
  if (differed.length) lines.push(`- sentences that differ, decided place by place (no annotation was taken as a whole): ${differed.join(', ')}`);
  if (changed.length) lines.push(`- of these, the adjudicator took another reading, or changed the sentence: ${changed.join(', ')}`);
  const how = Object.values(s.closed || {}).flatMap((m) => Object.values(m));
  const refused = how.filter((x) => x === 'refused').length;
  const own = how.filter((x) => x === 'own').length;
  if (refused) lines.push(`- places decided for the reading the version already had: ${refused}`);
  if (own) lines.push(`- differences decided in the adjudicator's own words: ${own}`);
  const log = Object.values(s.log || {}).flat();
  const count = (how) => log.filter((e) => e.how === how).length;
  if (log.length) lines.push(`- decided by a model (${[...new Set(log.map((e) => e.model).filter(Boolean))].join(', ') || 'model'}), stage by stage: ${count('taken')} taken from another annotator, ${count('kept')} kept, ${count('neither') + count('failed') + count('unanswered')} left to the adjudicator`);
  const points = Object.values(s.points || {}).flat();
  if (points.length) lines.push(`- places its reviews pointed out: ${points.length} (${points.filter((p) => p.dismissed).length} looked at and left)`);
  return lines.join('\n');
}

export function mergeDialog() {
  const s = session();
  const left = unsettled();
  if (left === null || left.length) return;          // (the button is not offered before everything is decided)
  const title = h('input', { type: 'text', class: 'md-merge-title', value: `Adjudicated annotation of ${umrPath(s.src.path)}` });
  const close = h('input', { type: 'checkbox', checked: true, class: 'md-close-others' });
  const out = h('div', { class: 'gh-done' });
  const err = h('div', { class: 'err' });
  const go = h('button', { class: 'btn primary md-merge-go', text: t('moMergeGo') });
  go.addEventListener('click', async () => {
    go.disabled = true;
    err.textContent = '';
    try {
      S.umrStale = true;
      const u = await assembled(true);
      const r = await mergeModerated(s.src, u.text, { title: title.value.trim(), body: mergeBody(s), others: s.annotators.map((a) => a.number).filter(Boolean),
        closeOthers: close.checked, onStep: (k) => { out.textContent = t(`ghStep.${k}`); } });
      clear(out, h('strong', { text: r.merged ? t('moMerged', { n: r.number }) : t('moNotMerged', { n: r.number, e: r.problem }) }), ' ',
        extLink(r.url, t('ghView')));
      if (r.merged) { update((x) => { x.merged = { url: r.url, number: r.number }; }); again(); }
      if (r.merged && r.problem) err.textContent = r.problem;
    } catch (e) { err.textContent = e.message; out.textContent = ''; }
    go.disabled = false;
  });
  openModal(t('moMergeTitle', { base: s.src.base }), h('div', { style: 'display:grid;gap:8px' },
    h('div', { class: 'note', text: t('moMergeDesc', { base: s.src.base }) }),
    h('label', { class: 'gh-field' }, h('span', { text: t('moMergeTitleLabel') }), title),
    h('label', { class: 'row' }, close, h('span', { text: t('moCloseOthers') })),
    err, h('div', { class: 'row' }, go, h('button', { class: 'btn', text: t('close'), onclick: closeModal })), out), { wide: false });
}
