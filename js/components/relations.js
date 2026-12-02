/**
 * A sentence's document-level relations (modal, temporal, coref) as a person reads them: by
 * group, each end as its words. With `edit`, a relation's label can be changed, a relation
 * removed, and a new one added between nodes of this and earlier sentences (bridge/relations.py).
 */

import { h, clear, toast } from '../infra/dom.js';
import { py } from '../infra/py.js';
import { t } from '../i18n/index.js';
import { S, afterChange } from '../state/session.js';
import './relations-strings.js';

/** The labels a relation of each group usually has (any other can still be kept as it is). */
const LABELS = {
  temporal: ['before', 'after', 'overlap', 'contained', 'depends-on'],
  modal: ['full-affirmative', 'partial-affirmative', 'neutral-affirmative', 'neutral-negative', 'partial-negative', 'full-negative', 'unspecified'],
  coref: ['same-entity', 'same-event', 'subset-of'],
};
const GROUPS = ['temporal', 'modal', 'coref'];
const CONSTANTS = ['author', 'document-creation-time', 'root', 'null-conceiver'];

// the nodes a new relation may name, for the sentence last asked about: {key, list}
let nodes = null;

/** One end of a document-level relation as a person reads it: its words, and its sentence when it is another. */
function endChip(v, text, here) {
  const m = /^s(\d+)[A-Za-z]/.exec(v);
  if (!m) return h('span', { class: 'fx-end const', text: t(`fxConst.${v}`) === `fxConst.${v}` ? v : t(`fxConst.${v}`) });
  const n = Number(m[1]);
  return h('span', { class: 'fx-end', title: v }, `「${text}」`, n !== here ? h('sub', { text: t('fxOtherSent', { n }) }) : null);
}

async function relationChanged(fn) {
  try {
    await fn();
    await afterChange();
  } catch (err) {
    toast(err.message, 6000);
  }
}

/** The sentence's document-level relations, by group, each end as words; with `edit`, they can be changed. */
export function relationsBlock(g, { edit = false } = {}) {
  const i = g.index - 1;
  const rows = GROUPS.concat([...new Set(g.doc.map((r) => r.group))].filter((x) => !GROUPS.includes(x))).map((group) => {
    const rs = g.doc.filter((r) => r.group === group);
    if (!rs.length) return null;
    return h('div', { class: 'fx-rel-group' },
      h('div', { class: 'fx-rel-name', text: t(`fxGroup.${group}`) === `fxGroup.${group}` ? group : t(`fxGroup.${group}`) }),
      h('div', {}, rs.map((r) => {
        const own = edit && r.origin;
        const label = own ? h('select', { class: 'fx-rel-label' },
          [...new Set([...(LABELS[group] || []), r.rel])].map((x) => h('option', { value: x, text: x, selected: x === r.rel }))) : h('span', { class: 'fx-rel-label', text: r.rel });
        if (own) label.addEventListener('change', () => relationChanged(() => py('change_doc_relation', { i, origin: r.origin, relation: label.value })));
        return h('div', { class: 'fx-rel' }, endChip(r.a, r.a_text, g.index), label, endChip(r.b, r.b_text, g.index),
          own ? h('button', { class: 'btn sm ghost fx-rel-del', title: t('fxDelete'), text: '✕',
            onclick: () => relationChanged(() => py('change_doc_relation', { i, origin: r.origin })) })
            : edit ? h('span', { class: 'note', text: t('fxFromEvent') }) : null);
      })));
  }).filter(Boolean);
  return h('div', { class: 'fx-rels' }, rows.length ? rows : h('div', { class: 'note', text: t('fxDocNone') }), edit ? addRelation(i) : null);
}

function addRelation(i) {
  const box = h('div', { class: 'fx-rel-form' });
  const details = h('details', { class: 'fx-rel-add' }, h('summary', { text: t('fxAddRel') }), box);
  details.addEventListener('toggle', async () => {
    if (!details.open || box.childNodes.length) return;
    const key = `${S.skillset}|${S.doc}|${i}|${S.graphStamp}`;
    if (nodes?.key !== key) nodes = { key, list: await py('doc_nodes', { i }).catch(() => []) };
    const ends = () => h('select', {}, h('option', { value: '', text: t('fxPick') }),
      CONSTANTS.map((c) => h('option', { value: c, text: t(`fxConst.${c}`) })),
      nodes.list.map((n) => h('option', { value: n.var, text: `「${n.text}」${n.sentence !== i + 1 ? ` ${t('fxOtherSent', { n: n.sentence })}` : ''}` })));
    const group = h('select', {}, GROUPS.map((x) => h('option', { value: x, text: t(`fxGroup.${x}`) })));
    const label = h('select', {});
    const fill = () => label.replaceChildren(...LABELS[group.value].map((x) => h('option', { value: x, text: x })));
    group.addEventListener('change', fill);
    fill();
    const a = ends();
    const b = ends();
    clear(box, group, a, label, b, h('button', { class: 'btn sm primary', text: t('fxAdd'), onclick: () => {
      if (!a.value || !b.value) return;
      relationChanged(() => py('add_doc_relation', { i, group: group.value, source: a.value, relation: label.value, target: b.value }));
    } }));
  });
  return details;
}
