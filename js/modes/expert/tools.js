/**
 * Expert mode: the tool calls of a sentence, and a person's own.
 *
 * The block is closed until asked for. Open, it lists what the sentence's steps looked up (a
 * call's answer is fetched when it is opened), and under them a form to call any tool of the
 * procedure with arguments of one's own: PropBank, the gold annotations, the guidelines. A
 * person's calls are look-ups: nothing of the annotation changes, and they are kept only while
 * the document is open here.
 */

import { h, clear } from '../../infra/dom.js';
import { S } from '../../state/session.js';
import { py } from '../../infra/py.js';
import { renderMarkdown } from '../../components/md.js';
import { t } from '../../i18n/index.js';
import { ui, docKey, remember } from './state.js';

/** A tool's answer as the model gets it: Markdown rendered, JSON as it is. */
function answer(text) {
  const s = String(text ?? '');
  try {
    JSON.parse(s);
    return h('pre', { class: 'block', text: s });
  } catch {
    return h('div', { class: 'block md-view' }, renderMarkdown(s, { lines: true }));
  }
}

/** What a field's text means for a parameter of this type; undefined for an empty field. */
function valueOf(text, type) {
  const s = text.trim();
  if (!s) return undefined;
  if (type === 'array') return s.split(/\s*[,，、;；\n]\s*/).filter(Boolean);
  if (type === 'integer' || type === 'number') return Number(s);
  if (type === 'boolean') return /^(1|true|yes|y|是)$/i.test(s);
  return s;
}

/** A person's own calls, the latest first and open. */
function askedList() {
  return ui.asked.map((c, k) => h('details', { class: 'fx-asked', open: k === 0 },
    h('summary', { class: 'mono' }, `${c.tool}(${JSON.stringify(c.args)})`, h('span', { class: 'badge', text: t('fxByHand') })),
    answer(c.result)));
}

/** The form: a tool, a field for each of its parameters, and the answers so far. */
function toolForm(specs) {
  const lang = S.desc?.doc?.lang || '';
  const pick = h('select', { class: 'fx-tool-pick' }, specs.map((s) => h('option', { value: s.name, text: s.name })));
  const about = h('div', { class: 'note fx-tool-about' });
  const fields = h('div', { class: 'fx-tool-fields' });
  const err = h('span', { class: 'err' });
  const out = h('div', { class: 'fx-tool-out' }, askedList());
  const call = h('button', { class: 'btn sm primary fx-tool-call', text: t('fxToolCall') });
  let inputs = [];
  const run = async () => {
    const spec = specs.find((s) => s.name === pick.value);
    const required = new Set(spec.parameters?.required || []);
    const args = {};
    for (const { name, type, input } of inputs) {
      const value = valueOf(input.value, type);
      if (value === undefined && required.has(name)) { err.textContent = t('fxToolNeeds', { name }); input.focus(); return; }
      if (value !== undefined) args[name] = value;
    }
    err.textContent = '';
    call.disabled = true;
    out.prepend(h('div', { class: 'loading' }, h('span', { class: 'spinner' }), '…'));
    const result = await py('call_tool', { name: spec.name, args }).catch((e) => e.message);
    ui.asked.unshift({ tool: spec.name, args, result });
    call.disabled = false;
    clear(out, askedList());
  };
  const fill = () => {
    const spec = specs.find((s) => s.name === pick.value);
    about.textContent = String(spec.description || '').split('\n')[0];
    about.title = spec.description || '';
    inputs = Object.entries(spec.parameters?.properties || {}).map(([name, p]) => {
      const input = h('input', { type: p.type === 'integer' || p.type === 'number' ? 'number' : 'text', class: 'fx-tool-arg', 'data-arg': name,
        value: name === 'language' ? lang : '', placeholder: p.type === 'array' ? t('fxToolList') : '' });
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        e.stopPropagation();          // (Enter is "next sentence" outside a field)
        run();
      });
      return { name, type: p.type, input };
    });
    const required = new Set(spec.parameters?.required || []);
    clear(fields, inputs.map(({ name, input }) => h('label', { class: 'fx-tool-field' },
      h('span', { class: 'mono', text: required.has(name) ? name : `${name}?` }), input)));
  };
  pick.addEventListener('change', fill);
  call.addEventListener('click', run);
  fill();
  return h('div', { class: 'card fx-tool-form' },
    h('div', { class: 'fx-tool-head' }, h('strong', { text: t('fxToolAsk') }), pick, call, err),
    about, fields, out);
}

/** The sentence's tool calls and the form to make one's own, closed until asked for. */
export function toolsBlock(i) {
  const list = h('div', { class: 'fx-tools-list' });
  const form = h('div', {});
  const key = `${docKey()}|${i}|${S.graphStamp}`;
  const count = () => (ui.tools?.key === key ? ui.tools.calls.length : '…');
  const details = remember(h('details', { class: 'fx-tools' }, h('summary', { text: t('fxTools', { n: count() }) }), list, form), 'tools');
  const fill = async () => {
    if (!details.open || list.childNodes.length) return;
    if (ui.tools?.key !== key) ui.tools = { key, calls: await py('sentence_tools', { i }).catch(() => []) };
    if (ui.specs?.key !== S.skillset) ui.specs = { key: S.skillset, list: await py('tool_specs').catch(() => []) };
    details.querySelector('summary').textContent = t('fxTools', { n: ui.tools.calls.length });
    clear(list, ui.tools.calls.length ? ui.tools.calls.map((c) => {
      const out = h('div', {});
      const one = h('details', {}, h('summary', { class: 'mono' }, `${c.skill} · ${c.tool}(${JSON.stringify(c.args)})`,
        c.simulated ? h('span', { class: 'badge', text: t('fxSimulated') }) : null,
        c.manual ? h('span', { class: 'badge', text: t('fxByHand') }) : null), out);
      one.addEventListener('toggle', async () => {
        if (one.open && !out.childNodes.length) clear(out, answer(String(await py('tool_result', { i, nid: c.step, k: c.k }).catch((e) => e.message)).slice(0, 20000)));
      });
      return one;
    }) : h('div', { class: 'note', text: t('fxToolsNone') }));
    clear(form, ui.specs.list.length ? toolForm(ui.specs.list) : null);
  };
  details.addEventListener('toggle', fill);
  fill();
  return details;
}
