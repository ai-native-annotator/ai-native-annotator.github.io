/**
 * Adjudicate mode, before a document is being adjudicated: where the annotations come from.
 *
 *   a repository   its annotations by the file they annotate (pull requests, or branches that
 *                  hold the file): tick two or more of one file
 *   this computer  two or more .umr files of the same text, one per annotator
 *
 * Either way they are compared, and the merged version starts as the first one's.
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

/**
 * The annotations ([{name, text, …}], two or more) compared; the merged version is a new document
 * `<name>.moderated` that starts as the first one's (the base). `src`: where it is merged in the
 * end (null: nowhere yet).
 */
async function begin(name, annotators, src) {
  ui.busy = t('moComparing');
  render();
  // the comparison first: annotations that are not of the same document stop here
  const summary = await compare(annotators);
  const res = await importDocument({ name: `${name}.moderated`, text: annotators[0].text, fmt: 'umr' });
  docSource(res.id, src);
  keep({ src, annotators, base: annotators[0].name, taken: {}, decisions: {}, keys: {}, verdicts: {}, merged: null }, res.id);
  await openImported(res);
  Object.assign(ui, { summary, doc: S.doc, view: 'sentence', detail: null, overview: null, whole: null, other: false, failed: {} });
  await takeAll(summary);
  const open = differing();
  ui.busy = '';
  ui.groups = null;
  ui.local = [];
  if (open.length && open[0] > 0) await selectItem(open[0]);
  status(t('moStarted', { same: summary.count - open.length, n: summary.count, base: session().base }));
}

/** begin(), with the page told while it runs and what went wrong shown. */
async function starting(fn) {
  ui.err = '';
  ui.starting = true;
  try {
    await fn();
  } catch (e) {
    ui.err = e.message;
    ui.busy = '';
  }
  ui.starting = false;
  ui.drawn = '';
  render();
}

/** The picked annotations of a repository's file, fetched and compared. */
const start = (group) => starting(async () => {
  const src = { ...ui.repo, base: ui.base, path: group.path };       // merged into the default branch
  const path = umrPath(src.path);
  const annotators = [];
  for (const p of group.sources.filter((x) => x.picked)) {
    ui.busy = t('moFetching', { name: p.name });
    render();
    const text = await fileText(p.repo, path, p.sha);
    if (text === null) throw new Error(t('moNoFile', { name: p.name, path }));
    annotators.push({ name: p.name, number: p.number, branch: p.branch, url: p.url, sha: p.sha, text });
  }
  await begin(path.split('/').pop().replace(/\.umr$/i, ''), annotators, src);
});

/** The files picked from this computer, compared. */
const startLocal = (name) => starting(() => begin(name, ui.local.map((f) => ({ name: f.name.trim(), text: f.text })), null));

/** A name nobody of `taken` has: the name itself, or the name with a number. */
function unused(name, taken) {
  let out = name;
  for (let k = 2; taken.includes(out); k++) out = `${name}-${k}`;
  return out;
}

/** What the files' names have in common at their start: the document they annotate, as a guess. */
function common(list) {
  if (!list.length) return '';
  let n = 0;
  while (n < list[0].length && list.every((x) => x[n] === list[0][n])) n++;
  return list[0].slice(0, n).replace(/[-_. ]+$/, '');
}

function localBlock() {
  const add = async (files) => {
    for (const f of files) {
      const text = await f.text();
      const base = f.name.replace(/\.(umr|txt)$/i, '');
      ui.local.push({ file: f.name, name: unused(base, ui.local.map((x) => x.name)), text });
    }
    ui.drawn = '';
    render();
  };
  const input = h('input', { type: 'file', class: 'md-files', accept: '.umr,.txt,text/plain', multiple: true });
  input.addEventListener('change', () => { add([...input.files]); input.value = ''; });
  const guess = common(ui.local.map((f) => f.file.replace(/\.(umr|txt)$/i, '')));
  const doc = h('input', { type: 'text', class: 'md-local-doc', value: ui.localName || guess || 'adjudicated', oninput: (e) => { ui.localName = e.target.value; } });
  // whether it can start is told as the names are typed, without drawing the form again: a click
  // on the button right after typing a name must still find the button
  const go = h('button', { class: 'btn primary md-start-local', text: t('moStart', { n: ui.local.length }), onclick: () => startLocal(doc.value.trim() || 'adjudicated') });
  const note = h('span', { class: 'note' });
  const check = () => {
    const who = ui.local.map((f) => f.name.trim());
    const ready = who.length >= 2 && who.every(Boolean) && new Set(who).size === who.length;
    go.disabled = !ready || Boolean(ui.busy);
    note.textContent = ready ? '' : t(who.length < 2 ? 'moNeedTwo' : 'moLocalNames');
  };
  check();
  return h('div', { class: 'md-local' },
    h('div', { class: 'note', text: t('moLocalDesc') }), input,
    ui.local.length ? h('ul', { class: 'md-pulls md-local-list' }, ui.local.map((f, k) => h('li', { class: 'row' },
      h('input', { type: 'text', class: 'md-local-name', value: f.name, title: t('moLocalName'), oninput: (e) => { f.name = e.target.value; check(); } }),
      h('span', { class: 'note', text: `${f.file}${k === 0 ? ` · ${t('moLocalFirst')}` : ''}` }),
      h('button', { class: 'btn sm ghost', title: t('moLocalDrop'), text: '✕', onclick: () => { ui.local.splice(k, 1); ui.drawn = ''; render(); } })))) : null,
    ui.local.length ? h('div', { class: 'row' }, h('label', { class: 'row' }, h('span', { class: 'note', text: t('moLocalDoc') }), doc), go, note) : null);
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
    h('h3', { text: t('moSetupTitle') }), h('div', { class: 'note', text: t('moSetupDesc') }),
    h('h4', { class: 'md-from', text: t('moFromRepo') }), needToken(),
    h('label', { class: 'gh-field' }, h('span', { text: t('moRepo') }), fields.repo),
    h('label', { class: 'gh-field' }, h('span', { text: t('moKeyword') }), keyword),
    h('div', {}, h('button', { class: 'btn md-find', text: t('moFind'), disabled: Boolean(ui.busy), onclick: () => find(fields) })),
    ui.groups ? (ui.groups.length ? h('ul', { class: 'md-groups' }, ui.groups.map(group)) : h('div', { class: 'warn', text: t('moNone') })) : null,
    h('h4', { class: 'md-from', text: t('moFromFiles') }), localBlock(),
    ui.busy ? h('div', { class: 'loading' }, h('span', { class: 'spinner' }), ui.busy) : null,
    ui.err ? h('div', { class: 'err', text: ui.err }) : null,
    ui.other && session() ? h('div', {}, h('button', { class: 'btn sm ghost', text: t('moPrev'), onclick: () => { ui.other = false; ui.drawn = ''; render(); } })) : null));
}
