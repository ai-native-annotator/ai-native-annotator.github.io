/**
 * Proposed changes of a graph or of a document-level relation (bridge/changes.py), as a person
 * reads them: one short line each (changeLine), a list of them to pick from (changeList), and a
 * text with what they change marked in it (markedLines).
 */

import { h } from '../infra/dom.js';

export function changeLine(c) {
  const span = Array.isArray(c.span) ? ` [${c.span.join('-')}]` : '';
  switch (c.op) {
    case 'add_node': return `+ (${c.var} / ${c.concept}${span})  ← ${c.parent} :${String(c.role || '').replace(/^:/, '')}`;
    case 'delete_node': return `− ${c.var}`;
    case 'rename_node': return `${c.var} / → ${c.concept}`;
    case 'add_relation': return `+ ${c.source} :${String(c.role || '').replace(/^:/, '')} ${c.target}`;
    case 'delete_relation': return `− ${c.source} :${String(c.role || '').replace(/^:/, '')} ${c.target}`;
    case 'set_attribute': return c.value == null || c.value === '' ? `− ${c.var} :${c.attribute}` : `${c.var} :${c.attribute} ${c.value}`;
    case 'add_doc_relation': return `+ ${c.group || ''}: (${c.source} :${String(c.relation || '').replace(/^:/, '')} ${c.target})`;
    case 'delete_doc_relation': return `− ${c.group || ''}: (${c.source} ${c.relation ? `:${String(c.relation).replace(/^:/, '')} ` : '… '}${c.target})`;
    case 'set_doc_relation': return `${c.group || ''}: (${c.source} → :${String(c.relation || '').replace(/^:/, '')} ${c.target})`;
    default: return JSON.stringify(c);
  }
}

/**
 * A list of changes, a row each: the change in a line, and its reason. With `picked` (a list of
 * booleans, changed in place) each has a box to tick, and `onPick(k)` says one was; `results`
 * (Map k -> {ok, why}) marks the ones that could not be made, said by `cannot(why)`.
 * `before(c, k)`: what stands before the line; `after(c, k, result)`: what follows the row;
 * `rowClass(c, k)`: more classes for the row.
 */
export function changeList(changes, { picked = null, disabled = false, onPick = null, results = null, cannot = (why) => why, before = null, after = null, rowClass = null } = {}) {
  return h('div', { class: 'change-list' }, changes.map((c, k) => {
    const res = results?.get(k);
    const line = h('span', { class: 'change-op', text: changeLine(c) });
    let head = line;
    if (picked) {
      const box = h('input', { type: 'checkbox', checked: picked[k], disabled });
      box.addEventListener('change', () => { picked[k] = box.checked; onPick?.(k); });
      head = h('label', {}, box, before?.(c, k), line);
    }
    return h('div', { class: `change-item${res && !res.ok ? ' failed' : ''}${rowClass ? ` ${rowClass(c, k)}` : ''}` }, head,
      c.reason ? h('div', { class: 'note', text: c.reason }) : null,
      res && !res.ok ? h('div', { class: 'err', text: cannot(res.why) }) : null,
      after?.(c, k, res));
  }));
}

/**
 * Lines of {t, m} segments (bridge/changes.py: a text with what changes marked "add", "del" or
 * "chg") as elements, a line each; `cls(m)`: the class of a marked segment.
 */
export function markedLines(lines, { cls = (m) => `mk-${m}`, line = '' } = {}) {
  return lines.map((ln) => h('span', { class: `marked-line${line ? ` ${line}` : ''}${ln.some((x) => x.m) ? ' differs' : ''}` },
    ln.map((x) => (x.m ? h('span', { class: cls(x.m, x), text: x.t }) : x.t))));
}
