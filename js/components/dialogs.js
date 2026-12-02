/** Settings, import, export, and answering Jev's questions by hand. */

import { h, clear, openModal, closeModal, toast, download } from '../infra/dom.js';
import { S, SKILLSETS, assembled, loadDocs, open, forgetChanges } from '../state/session.js';
import { settings, saveSettings, keys, saveKey, ROLES, KEY_NAMES, MODEL_CHOICES, JEV_VIA, VIA, currentChoice, route } from '../services/models/index.js';
import { bundle } from '../services/skill-files.js';
import { putImport, dropWork, workKey } from '../infra/db.js';
import { py } from '../infra/py.js';
import { t } from '../i18n/index.js';
import { token as githubToken, saveToken as saveGithubToken } from '../services/github.js';

/**
 * Settings, in four parts that fold: the API keys; the models (no choosing here: each role runs
 * the model picked in the toolbar, through the service the keys reach, shown as it is now); Jev,
 * through TypeSafe or OpenRouter; and how many steps run at once.
 */
export function openSettings() {
  const cfg = settings();
  const k = keys();
  const keyInputs = KEY_NAMES.map((p) => [p, h('input', { type: 'password', value: k[p] || '', autocomplete: 'off', id: `key-${p}`,
    placeholder: { openrouter: 'sk-or-…', anthropic: 'sk-ant-…', openai: 'sk-…', typesafe: 'ts-…' }[p] })]);
  const typed = () => Object.fromEntries(keyInputs.map(([p, inp]) => [p, inp.value.trim()]));
  // each maker's models: through its own key, through OpenRouter, or whichever the keys allow
  const viaPicks = Object.keys(cfg.via).map((m) => [m, h('select', { id: `via-${m}` }, VIA.map((v) => h('option', { value: v, text: t(`viaHow.${v}`), selected: cfg.via[m] === v })))]);
  const viaTyped = () => Object.fromEntries(viaPicks.map(([m, sel]) => [m, sel.value]));
  const models = h('div', { class: 'settings-models' });
  const jevVia = h('div', { class: 'row', role: 'radiogroup' }, Object.keys(JEV_VIA).map((v) => h('label', { class: 'row' },
    h('input', { type: 'radio', name: 'jev-via', value: v, checked: cfg.jev.via === v }), h('span', { text: t(`jevVia.${v}`) }))));
  const jevNote = h('div', { class: 'note' });
  const conc = h('input', { type: 'number', min: 1, max: 20, value: cfg.concurrency, style: 'width:5em', id: 'set-concurrency' });
  const github = h('input', { type: 'password', value: githubToken(), autocomplete: 'off', id: 'key-github', placeholder: 'github_pat_… / ghp_…' });

  // what the keys typed so far reach: each role's model and its service, and every model
  function show() {
    const ks = typed();
    const how = (id) => {
      const r = route(id, ks, viaTyped());
      return r ? `${r.model} · ${t(`via.${r.provider}`)}` : t('needsKey');
    };
    clear(models,
      h('div', { class: 'note', text: t('modelsNote') }),
      h('table', { class: 'legend settings-roles' }, h('tbody', {}, Object.keys(ROLES).map((r) => {
        const c = currentChoice(r);
        return h('tr', {}, h('td', { text: t(`roleNames.${r}`) }), h('td', {}, h('strong', { text: c?.label || '—' })),
          h('td', { class: route(c?.id, ks, viaTyped()) ? 'note' : 'warn', text: c ? how(c.id) : '' }));
      }))),
      h('details', {}, h('summary', { text: t('modelsAll') }),
        h('table', { class: 'legend' }, h('tbody', {}, MODEL_CHOICES.map((c) => h('tr', {},
          h('td', { text: c.maker === 'openai' ? 'OpenAI' : 'Anthropic' }), h('td', { text: c.label }),
          h('td', { class: route(c.id, ks, viaTyped()) ? 'note' : 'warn', text: how(c.id) })))))));
    const via = jevVia.querySelector('input:checked')?.value || 'openrouter';
    jevNote.textContent = ks[JEV_VIA[via].key] ? t('jevUses', { model: JEV_VIA[via].model, key: t(`keyNames.${JEV_VIA[via].key}`) })
      : t('jevNoKey', { key: t(`keyNames.${JEV_VIA[via].key}`) });
    jevNote.className = ks[JEV_VIA[via].key] ? 'note' : 'warn';
  }
  keyInputs.forEach(([, inp]) => inp.addEventListener('input', show));
  viaPicks.forEach(([, sel]) => sel.addEventListener('change', show));
  jevVia.addEventListener('change', show);
  show();

  const part = (title, ...kids) => h('details', { class: 'settings-part', open: true }, h('summary', { text: title }),
    h('div', { class: 'settings-body' }, kids));
  const body = h('div', { style: 'display:grid;gap:10px' },
    part(t('keys'),
      h('div', { class: 'form-grid', style: 'grid-template-columns:max-content 1fr' },
        keyInputs.map(([p, inp]) => [h('label', { for: inp.id, text: t(`keyNames.${p}`) }), inp])),
      h('div', { class: 'form-grid settings-via', style: 'grid-template-columns:max-content 1fr' },
        viaPicks.map(([m, sel]) => [h('label', { for: sel.id, text: t(`viaOf.${m}`) }), sel])),
      h('div', { class: 'note', text: t('viaNote') })),
    part('GitHub',
      h('div', { class: 'form-grid', style: 'grid-template-columns:max-content 1fr' }, h('label', { for: github.id, text: t('githubToken') }), github),
      h('div', { class: 'note', text: t('githubTokenNote') })),
    part(t('roles'), models),
    part(t('jevBackend'), jevVia, jevNote),
    part(t('otherSettings'), h('div', { class: 'row' }, h('label', { for: conc.id, text: t('concurrency') }), conc)),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', text: t('saveSettings'), onclick: () => {
      keyInputs.forEach(([p, inp]) => saveKey(p, inp.value));
      saveGithubToken(github.value);
      saveSettings({
        roles: cfg.roles,
        jev: { ...cfg.jev, via: jevVia.querySelector('input:checked')?.value || 'openrouter' },
        via: viaTyped(),
        concurrency: Math.max(1, Number(conc.value) || 6),
      });
      closeModal();
      toast(t('saveSettings'));
      document.dispatchEvent(new CustomEvent('settings-changed'));
    } })));
  openModal(t('settingsTitle'), body, { wide: false });
}

export function openImport() {
  const name = h('input', { type: 'text', value: 'my-document' });
  const area = h('textarea', { rows: 10, style: 'font-family:var(--sans)' });
  const file = h('input', { type: 'file', accept: '.txt,.umr,text/plain' });
  const formats = [['txt-lines', t('fmtLines')], ['txt-split', t('fmtSplit')], ['umr-load', t('fmtLoad')], ['umr', t('fmtUmr')]];
  const radios = formats.map(([v, label], k) => {
    const r = h('input', { type: 'radio', name: 'import-format', value: v, checked: k === 0 });
    return [v, r, h('label', { class: 'row' }, r, h('span', { text: label }))];
  });
  const pick = (v) => radios.forEach(([x, r]) => { r.checked = x === v; });
  const chosen = () => radios.find(([, r]) => r.checked)[0];
  // the document's language: found from the text (Chinese characters or not), or said (Uzbek)
  const lang = h('select', {}, [['', t('langAuto')], ['zh', '中文'], ['en', 'English'], ['uz', "O'zbekcha"]]
    .map(([v, label]) => h('option', { value: v, text: label })));
  const err = h('div', { class: 'err' });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    if (!f) return;
    area.value = await f.text();
    name.value = f.name.replace(/\.(txt|umr)$/i, '');
    // a .umr file, or text with `# :: snt` blocks: loaded when it has graphs, else re-annotated;
    // but a choice of the two already made (re-annotate a file that has graphs) is kept
    if (/\.umr$/i.test(f.name) || /^#\s*::\s*snt\d+/m.test(area.value)) {
      const graphs = /#\s*sentence level graph:\s*\n\s*\(/.test(area.value);
      if (!chosen().startsWith('umr')) pick(graphs ? 'umr-load' : 'umr');
      else if (chosen() === 'umr-load' && !graphs) pick('umr');
    } else if (chosen().startsWith('umr')) pick('txt-lines');
  });
  const body = h('div', { style: 'display:grid;gap:8px' },
    h('div', { class: 'note', text: t('importDesc') }), file,
    h('fieldset', { class: 'card', style: 'display:grid;gap:4px' }, h('legend', { text: t('importFormat') }), radios.map((x) => x[2])),
    h('label', { text: t('paste') }), area,
    h('label', { class: 'row' }, h('span', { text: t('docName') }), name),
    h('label', { class: 'row' }, h('span', { text: t('docLang') }), lang),
    err,
    h('div', {}, h('button', { class: 'btn primary', text: t('importGo'), onclick: async () => {
      const text = area.value.trim();
      if (!text) return;
      err.textContent = '';
      let res;
      try {
        res = await importDocument({ name: name.value.trim(), text, fmt: chosen(), lang: lang.value });
      } catch (e) {
        err.textContent = e.message;
        return;
      }
      closeModal();
      toast(t('imported', { id: res.id, n: res.sentences }));
      document.dispatchEvent(new CustomEvent('docs-changed', { detail: res.id }));
    } })));
  openModal(t('importTitle'), body, { wide: false });
}

/** A document put into the page's Python and kept in this browser: {id, sentences, lang}. */
export async function importDocument({ name, text, fmt, lang = '' }) {
  const res = await py('import_doc', { name, text, fmt, ...(lang ? { lang } : {}) });
  // the open document of this name is replaced: its unsaved changes must not be kept for it
  if (S.doc === res.id) await forgetChanges();
  await putImport({ name: res.id, text, fmt, lang: lang || null });
  // work kept for an earlier document of this name is not work on this one
  await Promise.all(SKILLSETS.map((s) => dropWork(workKey(s.id, res.id))));
  await loadDocs();
  return res;
}

/** An imported document opened, with the procedure of its language; done when it is on screen. */
export async function openImported(res) {
  const skillset = (SKILLSETS.find((s) => s.lang === res.lang) || SKILLSETS.find((s) => s.id === S.skillset) || SKILLSETS[0]).id;
  await reopen(skillset, res.id);
}

export async function exportAs(kind) {
  const base = `${S.doc}.${S.skillset}`;
  if (kind === 'umr' || kind === 'umr-raw') {
    S.umrStale = true;
    const u = await assembled(kind === 'umr');
    download(`${base}.umr`, u.text);
    toast(`${t('exported')} ${base}.umr${kind === 'umr' ? ` · ${t('alignAdded', { n: u.added.length })}` : ''}`);
  } else if (kind === 'train' || kind === 'train-all') {
    // one line per finished step: its context, input and output (no skill.md, no prompt)
    const r = await py('training', { unconfirmed: kind === 'train-all' });
    if (!r.records.length) { toast(r.left_out ? t('trainedLeft', { left: r.left_out }).trim() : t('nothing')); return; }
    const file = `${base}.train.jsonl`;
    download(file, r.records.map((x) => JSON.stringify(x)).join('\n') + '\n', 'application/jsonl');
    toast(t('trained', { n: r.records.length, file }) + (r.left_out ? t('trainedLeft', { left: r.left_out }) : ''));
  } else if (kind === 'json') {
    const rec = await py('export');
    download(`${base}.work.json`, JSON.stringify(rec, null, 1), 'application/json');
    toast(`${t('exported')} ${base}.work.json`);
  } else if (kind === 'skills') {
    const files = bundle(S.skillset);
    if (!Object.keys(files).length) { toast(t('nothing')); return; }
    download(`${S.skillset}.edited-skills.json`, JSON.stringify({ skillset: S.skillset, files }, null, 1), 'application/json');
    toast(`${t('exported')} ${Object.keys(files).length} files`);
  }
}

/** Go on from the work kept in this browser for the document being opened, or start over? */
export function askRestore(kept) {
  return new Promise((resolve) => {
    let answered = false;
    const answer = (what) => { answered = true; closeModal(); resolve(what); };
    const when = new Date(kept.at).toLocaleString();
    const body = h('div', { style: 'display:grid;gap:10px' },
      h('div', { text: t('restoreAsk', { when, steps: kept.steps, confirmed: kept.confirmed }) }),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary restore-yes', text: t('restoreYes'), onclick: () => answer('restore') }),
        h('button', { class: 'btn restore-no', text: t('restoreNo'), onclick: () => answer('discard') })));
    // closing the dialog opens the document fresh but does not throw the kept work away (the
    // first change made after that replaces it)
    openModal(t('restoreTitle'), body, { wide: false, close: () => { if (!answered) resolve('keep'); } });
  });
}

function fillSelectors() {
  const ss = document.getElementById('skillset');
  ss.replaceChildren(...SKILLSETS.map((s) => h('option', { value: s.id, text: s.label, selected: s.id === S.skillset })));
  const ds = document.getElementById('doc');
  ds.replaceChildren(...S.docs.map((d) => h('option', { value: d.id, text: `${d.id} (${d.lang}, ${d.sentences})`, selected: d.id === S.doc })));
}

export async function reopen(skillset, doc) {
  await open(skillset, doc);
  fillSelectors();
}
