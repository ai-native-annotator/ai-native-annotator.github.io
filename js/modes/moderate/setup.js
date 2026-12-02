/**
 * Moderate mode, before a document is being moderated: the repository, its annotations by the
 * file they annotate (pull requests, or branches that hold the file), and the start on one file.
 */

import { h, clear } from '../../infra/dom.js';
import { S, render, selectItem, status } from '../../state/session.js';
import { importDocument, openImported } from '../../components/dialogs.js';
import { annotationGroups, fileText, docSource, umrPath, parseRepo } from '../../services/github.js';
import { needToken, sourceFields } from '../../components/github-ui.js';
import { KEYS, readJson, writeJson } from '../../infra/local.js';
import { t } from '../../i18n/index.js';
import { ui, session, keep, differing } from './state.js';
import { compare, takeAll } from './work.js';

async function find(fields) {
  ui.err = '';
  ui.busy = t('moSearching');
  render();
  try {
    const repo = parseRepo(fields.repo.value);
    if (!repo) throw new Error(t('ghRepo'));
    ui.repo = { owner: repo.owner, repo: repo.repo };
    writeJson(KEYS.githubLast, { ...readJson(KEYS.githubLast, {}), ...ui.repo });
    const found = await annotationGroups(ui.repo, ui.keyword?.value || '');
    ui.base = found.base;
    ui.groups = found.groups.map((g) => ({ ...g, sources: g.sources.map((p) => ({ ...p, picked: true })) }));
  } catch (e) { ui.err = e.message; ui.groups = null; }
  ui.busy = '';
  ui.drawn = '';
  render();
}

/** The picked annotations of a file fetched and compared; the merged version starts as the first one's (the base). */
async function start(group) {
  const src = { ...ui.repo, base: ui.base, path: group.path };       // merged into the default branch
  const picked = group.sources.filter((p) => p.picked);
  ui.err = '';
  ui.starting = true;
  try {
    const path = umrPath(src.path);
    const annotators = [];
    for (const p of picked) {
      ui.busy = t('moFetching', { name: p.name });
      render();
      const text = await fileText(p.repo, path, p.sha);
      if (text === null) throw new Error(t('moNoFile', { name: p.name, path }));
      annotators.push({ name: p.name, number: p.number, branch: p.branch, url: p.url, sha: p.sha, text });
    }
    ui.busy = t('moComparing');
    render();
    // the comparison first: annotations that are not of the same document stop here
    const summary = await compare(annotators);
    const name = `${path.split('/').pop().replace(/\.umr$/i, '')}.moderated`;
    const res = await importDocument({ name, text: annotators[0].text, fmt: 'umr' });
    docSource(res.id, src);
    keep({ src, annotators, base: annotators[0].name, taken: {}, closed: {}, remarks: {}, against: null, merged: null }, res.id);
    await openImported(res);
    Object.assign(ui, { summary, doc: S.doc, detail: null, shown: null, pending: null, hint: null, other: false });
    await takeAll(summary);
    const open = differing();
    ui.busy = '';
    ui.groups = null;
    if (open.length && open[0] > 0) await selectItem(open[0]);
    status(t('moStarted', { same: summary.count - open.length, n: summary.count, base: session().base }));
  } catch (e) {
    ui.err = e.message;
    ui.busy = '';
  }
  ui.starting = false;
  ui.drawn = '';
  render();
}

export function setup(el) {
  const fields = ui.fields || (ui.fields = sourceFields(docSource(S.doc)));
  const keyword = ui.keyword || (ui.keyword = h('input', { type: 'text', class: 'md-keyword', placeholder: 'chinese_umr-0023' }));
  keyword.onkeydown = (e) => { if (e.key === 'Enter') find(fields); };
  const where = (p) => (p.kind === 'pull' ? [h('a', { href: p.url, target: '_blank', rel: 'noopener', text: `#${p.number}` }),
    h('span', { class: 'note', text: `→ ${p.branch} · ${p.title} · ${String(p.updated || '').slice(0, 10)}` })]
    : [h('a', { href: p.url, target: '_blank', rel: 'noopener', text: t('moBranch', { name: p.branch }) })]);
  const group = (g) => {
    const picked = g.sources.filter((p) => p.picked).length;
    return h('li', { class: 'md-group card' },
      h('div', { class: 'row' }, h('strong', { class: 'md-file', text: g.path }), h('span', { class: 'note', text: t('moCopies', { n: g.sources.length }) })),
      h('ul', { class: 'md-pulls' }, g.sources.map((p) => h('li', {}, h('label', { class: 'row' },
        h('input', { type: 'checkbox', checked: p.picked, onchange: (e) => { p.picked = e.target.checked; ui.drawn = ''; render(); } }),
        h('strong', { text: p.name }), where(p))))),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary md-start', text: t('moStart', { n: picked }), disabled: picked < 2 || Boolean(ui.busy), onclick: () => start(g) }),
        picked < 2 ? h('span', { class: 'note', text: t('moNeedTwo') }) : null));
  };
  clear(el, h('div', { class: 'md-setup card' },
    h('h3', { text: t('moSetupTitle') }), h('div', { class: 'note', text: t('moSetupDesc') }), needToken(),
    h('label', { class: 'gh-field' }, h('span', { text: t('moRepo') }), fields.repo),
    h('label', { class: 'gh-field' }, h('span', { text: t('moKeyword') }), keyword),
    h('div', {}, h('button', { class: 'btn md-find', text: t('moFind'), disabled: Boolean(ui.busy), onclick: () => find(fields) })),
    ui.groups ? (ui.groups.length ? h('ul', { class: 'md-groups' }, ui.groups.map(group)) : h('div', { class: 'warn', text: t('moNone') })) : null,
    ui.busy ? h('div', { class: 'loading' }, h('span', { class: 'spinner' }), ui.busy) : null,
    ui.err ? h('div', { class: 'err', text: ui.err }) : null,
    ui.other && session() ? h('div', {}, h('button', { class: 'btn sm ghost', text: t('moPrev'), onclick: () => { ui.other = false; ui.drawn = ''; render(); } })) : null));
}
