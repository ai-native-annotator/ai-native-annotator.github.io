/**
 * The annotator's two dialogs with GitHub (github.js): open a file of a repository as a document
 * of this page, and submit the annotation of the open document as a pull request.
 */

import { h, clear, openModal, closeModal, toast, extLink } from '../infra/dom.js';
import { S, assembled } from '../state/session.js';
import { py } from '../infra/py.js';
import { importDocument, openImported, openSettings, languageConfirm } from './dialogs.js';
import { token, parseRepo, repoInfo, listFiles, fileText, docSource, umrPath, submitAnnotation, whoami } from '../services/github.js';
import { KEYS, readJson, writeJson } from '../infra/local.js';
import { t } from '../i18n/index.js';
import './github-strings.js';

/** The line shown instead of a form when there is no token. */
export function needToken() {
  return token() ? null : h('div', { class: 'warn row gh-no-token' }, h('span', { text: t('ghNoToken') }),
    h('button', { class: 'btn sm', text: t('ghSetToken'), onclick: openSettings }));
}

/** The repository, branch and path fields every GitHub form starts with, filled from what was used last. */
export function sourceFields(from = null) {
  const last = from || readJson(KEYS.githubLast, null) || {};
  const repo = h('input', { type: 'text', class: 'gh-repo', value: last.owner ? `${last.owner}/${last.repo}` : '', placeholder: 'owner/name' });
  const branch = h('input', { type: 'text', class: 'gh-branch', value: last.base || '', placeholder: 'main' });
  const path = h('input', { type: 'text', class: 'gh-path', value: last.path || '', placeholder: 'docs/example.txt' });
  /** {owner, repo, base, path} as typed (an address fills branch and path); base asked from GitHub when empty. */
  const read = async ({ needPath = true } = {}) => {
    const r = parseRepo(repo.value);
    if (!r) throw new Error(t('ghRepo'));
    if (r.base && !branch.value.trim()) branch.value = r.base;
    if (r.path && !path.value.trim()) path.value = r.path;
    const src = { owner: r.owner, repo: r.repo, base: branch.value.trim() || (await repoInfo(r)).default_branch, path: path.value.trim().replace(/^\/+/, '') };
    if (needPath && !src.path) throw new Error(t('ghPath'));
    branch.value = src.base;
    writeJson(KEYS.githubLast, src);
    return src;
  };
  return { repo, branch, path, read };
}

export function openFromGitHub() {
  const f = sourceFields();
  const files = h('select', { class: 'gh-files', size: 8, style: 'width:100%' });
  const how = h('select', { class: 'gh-how' });
  const err = h('div', { class: 'err' });
  const go = h('button', { class: 'btn primary gh-open-go', text: t('ghOpenGo'), disabled: true });
  const lang = languageConfirm();
  let text = '';
  const formats = () => {
    const p = files.value || f.path.value;
    const isUmr = /\.umr$/i.test(p) || /^#\s*::\s*snt\d+/m.test(text);
    const graphs = /#\s*sentence level graph:\s*\n\s*\(/.test(text);
    const list = isUmr ? (graphs ? ['umr-load', 'umr'] : ['umr']) : ['txt-lines', 'txt-split'];
    clear(how, list.map((v) => h('option', { value: v, text: t({ 'txt-lines': 'fmtLines', 'txt-split': 'fmtSplit', 'umr-load': 'fmtLoad', umr: 'fmtUmr' }[v]) })));
  };
  const pick = async () => {
    err.textContent = '';
    go.disabled = true;
    try {
      if (files.value) f.path.value = files.value;
      const src = await f.read();
      text = await fileText(src, src.path, src.base);
      if (text === null) throw new Error(`${src.path}: 404`);
      formats();
      await lang.detect(text);
      go.disabled = false;
    } catch (e) { err.textContent = e.message; }
  };
  files.addEventListener('change', pick);
  f.path.addEventListener('change', pick);
  const list = async () => {
    err.textContent = '';
    try {
      const src = await f.read({ needPath: false });
      const paths = await listFiles(src);
      clear(files, paths.map((p) => h('option', { value: p, text: p, selected: p === src.path })));
      if (!paths.length) err.textContent = t('ghNoFiles');
      else if (files.value) await pick();
    } catch (e) { err.textContent = e.message; }
  };
  go.addEventListener('click', async () => {
    err.textContent = '';
    go.disabled = true;
    try {
      const src = await f.read();
      const name = src.path.split('/').pop().replace(/\.(txt|umr)$/i, '');
      const res = await importDocument({ name, text, fmt: how.value, lang: lang.value() });
      docSource(res.id, src);
      closeModal();
      await openImported(res);
      toast(t('ghOpened', { repo: `${src.owner}/${src.repo}`, path: src.path, n: res.sentences }), 9000);
    } catch (e) { err.textContent = e.message; go.disabled = false; }
  });
  const body = h('div', { style: 'display:grid;gap:8px' },
    h('div', { class: 'note', text: t('ghOpenDesc') }), needToken(),
    h('label', { class: 'gh-field' }, h('span', { text: t('ghRepo') }), f.repo),
    h('label', { class: 'gh-field' }, h('span', { text: t('ghBranch') }), f.branch),
    h('div', {}, h('button', { class: 'btn gh-list', text: t('ghList'), onclick: list })),
    files,
    h('label', { class: 'gh-field' }, h('span', { text: t('ghPath') }), f.path),
    h('label', { class: 'gh-field' }, h('span', { text: t('ghHow') }), how),
    lang.el,
    err, h('div', {}, go));
  openModal(t('ghOpenTitle'), body, { wide: false });
}

export async function openSubmit() {
  const known = docSource(S.doc);
  const f = sourceFields(known);
  const note = h('textarea', { rows: 3, class: 'gh-note', style: 'font-family:var(--sans)' });
  const err = h('div', { class: 'err' });
  const done = h('div', { class: 'gh-done' });
  const as = h('div', { class: 'note' });
  const go = h('button', { class: 'btn primary gh-submit-go', text: t('ghSubmitGo') });
  const items = await py('items', { w: 'sentence' }).catch(() => []);
  const empty = items.filter((x) => x.status === 'new').length;
  if (token()) whoami().then((u) => { as.textContent = t('ghSubmitAs', { login: u.login }); }).catch((e) => { err.textContent = e.message; });
  go.addEventListener('click', async () => {
    err.textContent = '';
    go.disabled = true;
    try {
      const src = await f.read();
      S.umrStale = true;
      const u = await assembled(true);
      const r = await submitAnnotation(src, u.text, { note: note.value.trim(), onStep: (k) => { done.textContent = t(`ghStep.${k}`); } });
      docSource(S.doc, src);
      clear(done, h('strong', { text: t(r.updated ? 'ghUpdated' : 'ghSubmitted', { n: r.number }) }), ' ',
        extLink(r.url, t('ghView')),
        r.madeBase ? h('div', { class: 'note gh-made', text: t('ghMadeBranch', { base: r.madeBase }) }) : null);
      toast(t(r.updated ? 'ghUpdated' : 'ghSubmitted', { n: r.number }));
    } catch (e) { err.textContent = e.message; done.textContent = ''; }
    go.disabled = false;
  });
  const body = h('div', { style: 'display:grid;gap:8px' },
    needToken(),
    known ? h('div', { text: t('ghSubmitTo', { repo: `${known.owner}/${known.repo}`, base: known.base, path: umrPath(known.path) }) }) : null,
    h('label', { class: 'gh-field' }, h('span', { text: t('ghRepo') }), f.repo),
    h('label', { class: 'gh-field' }, h('span', { text: t('ghBranch') }), f.branch),
    h('label', { class: 'gh-field' }, h('span', { text: t('ghPath') }), f.path),
    as, empty ? h('div', { class: 'warn', text: t('ghUnfinished', { n: empty }) }) : null,
    h('label', { class: 'gh-field' }, h('span', { text: t('ghNote') }), note),
    err, h('div', {}, go), done);
  openModal(t('ghSubmitTitle'), body, { wide: false });
}

/** The toolbar's GitHub menu. */
export function setupGitHub() {
  const menu = document.getElementById('menu-github');
  document.getElementById('btn-github').addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; });
  document.addEventListener('click', () => { menu.hidden = true; });
  menu.querySelector('[data-github="open"]').addEventListener('click', openFromGitHub);
  menu.querySelector('[data-github="submit"]').addEventListener('click', () => openSubmit().catch((e) => toast(e.message)));
}
