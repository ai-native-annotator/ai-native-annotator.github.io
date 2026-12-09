/** Adjudicate mode: the merged version written to the repository, once nothing is left to decide. */

import { h, clear, openModal, closeModal } from '../../infra/dom.js';
import { S, render, assembled } from '../../state/session.js';
import { umrPath, mergeModerated, docSource } from '../../services/github.js';
import { sourceFields, needToken } from '../../components/github-ui.js';
import { KEYS, readJson } from '../../infra/local.js';
import { t } from '../../i18n/index.js';
import { ui, session, update, SCORES, MODES, pct, differing, openAt, tally, names, standing, modeOf, modelName } from './state.js';

/** The sentences that still have a point to decide (null: not counted yet). */
export function unsettled() {
  if (!ui.overview?.list) return null;
  const s = session();
  return differing().filter((i) => openAt(i, s) > 0);
}

const MODE_SAYS = {
  majority: 'the majority\'s reading', minority: 'a minority\'s reading, against the majority', pick: 'one reading picked where there was no majority',
  either: 'either reading acceptable (left as it was)', new: 'none of the readings: written by the model', human: 'none of the readings: written by the adjudicator',
};

/** What the merge's pull request says: what was compared, how much it agrees, how the points were settled and in whose favour. */
function mergeBody(s, path) {
  const who = (a) => (a.number ? `#${a.number}` : a.branch ? `branch \`${a.branch}\`` : 'a file') + (a.sha ? ` (${a.sha.slice(0, 7)})` : '');
  const lines = [`Adjudicated UMR annotation of \`${path}\`, made with the SkillParse workbench (Adjudicate mode).`, '',
    '### Annotations compared', '', ...s.annotators.map((a) => `- ${a.name}: ${who(a)}`), '',
    '### Agreement (AnCast++ F)', '', '| Pair | Sentence | Modal | Temporal | Coreference | Comprehensive | Identical sentences |', '|---|---|---|---|---|---|---|',
    ...ui.summary.pairs.map((p) => `| ${p.a} · ${p.b} | ${SCORES.map((k) => pct(p[k])).join(' | ')} | ${p.same}/${ui.summary.count} |`), '',
    '### How the points of disagreement were settled', ''];
  const counts = tally(s);
  const same = ui.summary.sentences.filter((x) => x.same).length;
  lines.push(`- identical in all annotations: ${same} of ${ui.summary.count} sentences`);
  for (const m of MODES) if (counts[m] && MODE_SAYS[m]) lines.push(`- ${MODE_SAYS[m]}: ${counts[m]}`);
  // in whose favour, and who decided
  const won = Object.fromEntries(names(s).map((n) => [n, 0]));
  let model = 0;
  let person = 0;
  (ui.overview?.list || []).forEach((list, i) => list.forEach((p) => {
    const rec = standing(s, i, p);
    if (modeOf(p, rec) === 'open') return;
    if (rec?.by === 'model') model++; else person++;
    for (const [n, r] of Object.entries(p.readings)) if (r && r.key === p.current.key) won[n]++;
  }));
  lines.push('', `The merged version has the reading of ${Object.entries(won).map(([n, k]) => `${n} at ${k} points`).join(', ')}.`,
    `${model} points stand as a model decided them${model ? ` (${[...new Set(Object.values(s.verdicts || {}).map((v) => modelName(v.model)).filter(Boolean))].join(', ')})` : ''}, ${person} as the adjudicator did.`);
  return lines.join('\n');
}

export function mergeDialog() {
  const s = session();
  const left = unsettled();
  if (left === null || left.length) return;          // (the button is not offered before everything is decided)
  // annotations read from files have no repository yet: the adjudicator says where the merged version goes
  // (the repository used last, with this document's own file name)
  const path = s.src ? umrPath(s.src.path) : `${S.doc.replace(/\.moderated$/, '')}.umr`;
  const fields = s.src ? null : sourceFields(docSource(S.doc) || { ...readJson(KEYS.githubLast, {}), path });
  const title = h('input', { type: 'text', class: 'md-merge-title', value: `Adjudicated annotation of ${path}` });
  const close = h('input', { type: 'checkbox', checked: true, class: 'md-close-others' });
  const others = s.annotators.map((a) => a.number).filter(Boolean);
  const out = h('div', { class: 'gh-done' });
  const err = h('div', { class: 'err' });
  const go = h('button', { class: 'btn primary md-merge-go', text: t('moMergeGo') });
  go.addEventListener('click', async () => {
    go.disabled = true;
    err.textContent = '';
    try {
      const src = s.src || docSource(S.doc, await fields.read());       // (kept: merging again goes to the same place)
      S.umrStale = true;
      const u = await assembled(true);
      const r = await mergeModerated(src, u.text, { title: title.value.trim(), body: mergeBody(s, umrPath(src.path)), others,
        closeOthers: close.checked, onStep: (k) => { out.textContent = t(`ghStep.${k}`); } });
      clear(out, h('strong', { text: r.merged ? t('moMerged', { n: r.number }) : t('moNotMerged', { n: r.number, e: r.problem }) }), ' ',
        h('a', { href: r.url, target: '_blank', rel: 'noopener', text: t('ghView') }));
      if (r.merged) { update((x) => { x.merged = { url: r.url, number: r.number }; }); ui.drawn = ''; render(); }
      if (r.merged && r.problem) err.textContent = r.problem;
    } catch (e) { err.textContent = e.message; out.textContent = ''; }
    go.disabled = false;
  });
  const base = s.src?.base || '';
  openModal(t('moMergeTitle', { base: base || 'GitHub' }), h('div', { style: 'display:grid;gap:8px' },
    h('div', { class: 'note', text: t('moMergeDesc', { base: base || t('moMergeBase') }) }),
    fields ? [needToken(), h('label', { class: 'gh-field' }, h('span', { text: t('moRepo') }), fields.repo),
      h('label', { class: 'gh-field' }, h('span', { text: t('ghBranch') }), fields.branch),
      h('label', { class: 'gh-field' }, h('span', { text: t('ghPath') }), fields.path)] : null,
    h('label', { class: 'gh-field' }, h('span', { text: t('moMergeTitleLabel') }), title),
    others.length ? h('label', { class: 'row' }, close, h('span', { text: t('moCloseOthers') })) : null,
    err, h('div', { class: 'row' }, go, h('button', { class: 'btn', text: t('close'), onclick: closeModal })), out), { wide: false });
}
