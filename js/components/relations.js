/**
 * Document-level relations (modal, temporal, coref) as a person reads them: by group, each end
 * as its variable and its words (a modal relation's: its variable and concept). With `edit`, a relation's label can be changed, a relation removed, and a new one
 * added (bridge/relations.py).
 *
 *   relationsBlock(g)             one sentence's relations; a new one is between nodes of this and
 *                                 the sentences just before it
 *   documentRelations(graphs)     every sentence's relations of the groups that reach across
 *                                 sentences (temporal, coref), each with its sentence; a new one is
 *                                 between any two nodes of the document
 *
 * `onHover(variables | null)`: the relation the pointer is on (its two ends), for whoever shows the
 * text to mark their words in it.
 */

import { h, clear, toast } from '../infra/dom.js';
import { py } from '../infra/py.js';
import { t, tOr } from '../i18n/index.js';
import { S, afterChange } from '../state/session.js';
import { applyPanel } from '../state/panel.js';
import './relations-strings.js';

/** The labels a relation of each group usually has (any other can still be kept as it is). */
const LABELS = {
  temporal: ['before', 'after', 'overlap', 'contained', 'depends-on'],
  modal: ['full-affirmative', 'partial-affirmative', 'neutral-affirmative', 'neutral-negative', 'partial-negative', 'full-negative', 'unspecified'],
  coref: ['same-entity', 'same-event', 'subset-of'],
};
const GROUPS = ['temporal', 'modal', 'coref'];
/** The groups whose relations reach from one sentence to another (a modal relation stays inside its sentence). */
export const ACROSS = ['temporal', 'coref'];
const CONSTANTS = ['author', 'document-creation-time', 'root', 'null-conceiver'];

// the nodes a new relation may name, for the sentence last asked about: {key, list}
let nodes = null;

const groupName = (group) => tOr(`fxGroup.${group}`, group);
/** The number of the sentence a variable is of (s3x2: 3); 0 for what is not a variable (a constant). */
export const sentenceOfVar = (v) => Number(/^s(\d+)[A-Za-z]/.exec(String(v ?? ''))?.[1] || 0);
const isNode = (v) => sentenceOfVar(v) > 0;
/** A node's words as they are written (Chinese without spaces between its characters). */
export const wordsOf = (n) => (S.desc?.doc?.lang === 'zh' ? String(n?.words || '').replace(/ /g, '') : String(n?.words || ''));
/** The menus of a new relation's group and label: the labels are those of the group picked. */
function groupAndLabel(groups) {
  const group = h('select', {}, groups.map((x) => h('option', { value: x, text: t(`fxGroup.${x}`) })));
  const label = h('select', {});
  const fill = () => label.replaceChildren(...LABELS[group.value].map((x) => h('option', { value: x, text: x })));
  group.addEventListener('change', fill);
  fill();
  return { group, label };
}

/**
 * One end of a document-level relation as a person reads it and can point at it: its variable,
 * then its words (`concept` given: its concept instead, as a modal relation's event is named), and
 * its sentence when it is another.
 */
export function endChip(v, text, here, concept = '') {
  const n = sentenceOfVar(v);
  if (!n) return h('span', { class: 'fx-end const', text: tOr(`fxConst.${v}`, v) });
  return h('span', { class: 'fx-end', title: concept ? `${v} / ${concept}「${text}」` : v, 'data-var': v },
    h('span', { class: 'fx-end-var', text: v }), concept ? h('span', { class: 'fx-end-concept', text: ` / ${concept}` }) : `「${text}」`,
    n !== here ? h('sub', { text: t('fxOtherSent', { n }) }) : null);
}

async function relationChanged(fn) {
  try {
    await fn();
    await afterChange();
  } catch (err) {
    toast(err.message, 6000);
  }
}

/**
 * One relation, of the sentence whose number is `index`: its two ends as words, its label (a
 * menu when it can be changed) and, when it can, the button that removes it. `here`: the sentence
 * on screen (an end in another sentence says which); null when the row says its own sentence.
 */
export function relationRow(r, index, { edit, here, onHover, onJump, conceptOf }) {
  // a modal relation's ends are named by their concepts: the strength is of that event
  const concept = (v) => (r.group === 'modal' && conceptOf ? conceptOf(v) || '' : '');
  const i = index - 1;
  const own = edit && r.origin;
  // (author :<strength> <event>) is written from the event's modal strength: changed here, it is
  // the event's `modstr` attribute (in its step's JSON) that changes
  const strength = edit && !r.origin && r.group === 'modal' && r.a === 'author' && isNode(r.b);
  const setStrength = (value) => relationChanged(async () => {
    const res = await applyPanel('global_change', i, [{ op: 'set_attribute', var: r.b, attribute: 'modstr', value }]);
    const failed = res.applied.find((a) => !a.ok);
    if (failed) throw new Error(tOr('fxCannot', failed.why, { why: failed.why }));
  });
  const label = own || strength ? h('select', { class: 'fx-rel-label', title: strength ? t('fxFromEvent') : '' },
    [...new Set([...(LABELS[r.group] || []), r.rel])].map((x) => h('option', { value: x, text: x, selected: x === r.rel }))) : h('span', { class: 'fx-rel-label', text: r.rel });
  if (own) label.addEventListener('change', () => relationChanged(() => py('change_doc_relation', { i, origin: r.origin, relation: label.value })));
  if (strength) label.addEventListener('change', () => setStrength(label.value));
  const row = h('div', { class: 'fx-rel', 'data-a': r.a, 'data-b': r.b, 'data-group': r.group, 'data-s': index },
    here === null ? h('button', { class: 'btn sm link fx-rel-at', title: t('fxGoSent', { n: index }), text: t('fxOtherSent', { n: index }), onclick: () => onJump?.(i) }) : null,
    endChip(r.a, r.a_text, here ?? index, concept(r.a)), label, endChip(r.b, r.b_text, here ?? index, concept(r.b)),
    own ? h('button', { class: 'btn sm ghost fx-rel-del', title: t('fxDelete'), text: '✕',
      onclick: () => relationChanged(() => py('change_doc_relation', { i, origin: r.origin })) })
      : strength ? [h('button', { class: 'btn sm ghost fx-rel-del', title: t('fxDelete'), text: '✕', onclick: () => setStrength(null) }),
        h('span', { class: 'note fx-from-event', text: t('fxFromEvent') })]
        : null);
  if (onHover) {
    row.addEventListener('mouseenter', () => onHover([r.a, r.b].filter(isNode)));
    row.addEventListener('mouseleave', () => onHover(null));
  }
  return row;
}

/**
 * The sentence's document-level relations, by group, each end as its variable and words; with
 * `edit`, they can be changed. `groups`: only these groups (the whole document shows a sentence's
 * modal relations with it, and the others after all the sentences).
 */
export function relationsBlock(g, { edit = false, onHover = null, groups = null } = {}) {
  const i = g.index - 1;
  const conceptOf = (v) => g.nodes.find((n) => n.var === v)?.concept;
  const shown = groups || GROUPS.concat([...new Set(g.doc.map((r) => r.group))].filter((x) => !GROUPS.includes(x)));
  const rows = shown.map((group) => {
    const rs = g.doc.filter((r) => r.group === group);
    if (!rs.length) return null;
    return h('div', { class: 'fx-rel-group' },
      h('div', { class: 'fx-rel-name', text: groupName(group) }),
      h('div', {}, rs.map((r) => relationRow(r, g.index, { edit, here: g.index, onHover, conceptOf }))));
  }).filter(Boolean);
  return h('div', { class: 'fx-rels' }, rows.length ? rows : h('div', { class: 'note', text: t(groups ? 'fxGroupNone' : 'fxDocNone') }), edit ? addRelation(i, groups || GROUPS) : null);
}

/**
 * A sentence's document-level annotation as the file writes it, as marked lines (lists of {t, m},
 * for markedLines), with only the relations of `groups`. `marked`: the lines of a proposal's
 * preview (panel_preview's doc_lines) instead of the relations as they are; a relation of another
 * group that the proposal changes stays, so that the change is not hidden.
 */
export function documentLines(g, groups, marked = null) {
  let rows;
  if (marked) {
    let group = '';
    rows = marked.slice(1).map((line) => {
      group = /^\s*:([\w-]+) \($/.exec(line[0]?.t || '')?.[1] || group;
      let parts = line.slice(1);
      while (parts.length && parts[parts.length - 1].t === ')') parts = parts.slice(0, -1);
      return { group, parts };
    }).filter((r) => (groups.includes(r.group) || r.parts.some((x) => x.m)) && r.parts.map((x) => x.t).join('') !== '(root :modal author)');
  } else rows = g.doc.filter((r) => groups.includes(r.group)).map((r) => ({ group: r.group, parts: [{ t: `(${r.a} :${r.rel} ${r.b})` }] }));
  // the root's fixed relation is written in the file and is not one of the sentence's relations
  const root = '(root :modal author)';
  if (groups.includes('modal') && (g.document || '').includes(root)) rows.unshift({ group: 'modal', parts: [{ t: root }] });
  const lines = [[{ t: `(s${g.index}s0 / sentence` }]];
  // the groups in the file's order
  for (const group of [...new Set(GROUPS.concat(rows.map((r) => r.group)))].filter((x) => rows.some((r) => r.group === x))) {
    const head = `    :${group} (`;
    rows.filter((r) => r.group === group).forEach((r, k) => lines.push([{ t: k ? ' '.repeat(head.length) : head }, ...r.parts]));
    lines[lines.length - 1].push({ t: ')' });
  }
  lines[lines.length - 1].push({ t: ')' });
  return lines;
}

function addRelation(i, groups = GROUPS) {
  const box = h('div', { class: 'fx-rel-form' });
  const details = h('details', { class: 'fx-rel-add' }, h('summary', { text: t('fxAddRel') }), box);
  details.addEventListener('toggle', async () => {
    if (!details.open || box.childNodes.length) return;
    const key = `${S.skillset}|${S.doc}|${i}|${S.graphStamp}`;
    if (nodes?.key !== key) nodes = { key, list: await py('doc_nodes', { i }).catch(() => []) };
    const ends = () => h('select', {}, h('option', { value: '', text: t('fxPick') }),
      CONSTANTS.map((c) => h('option', { value: c, text: t(`fxConst.${c}`) })),
      nodes.list.map((n) => h('option', { value: n.var, text: `${n.var}「${n.text}」${n.sentence !== i + 1 ? ` ${t('fxOtherSent', { n: n.sentence })}` : ''}` })));
    const { group, label } = groupAndLabel(groups);
    const a = ends();
    const b = ends();
    clear(box, group, a, label, b, h('button', { class: 'btn sm primary', text: t('fxAdd'), onclick: () => {
      if (!a.value || !b.value) return;
      relationChanged(() => py('add_doc_relation', { i, group: group.value, source: a.value, relation: label.value, target: b.value }));
    } }));
  });
  return details;
}

// ------------------------------------------------------------------ the whole document's relations

/** A node as a person picks it: its words, else its concept (Chinese words without spaces between characters). */
const nodeText = (n) => {
  const words = wordsOf(n);
  return words ? `${n.var}「${words}」` : `${n.var} (${n.concept})`;
};

/**
 * One end of a new relation between any two nodes of the document: its sentence (or "a constant"),
 * then the node. `set(variable)` chooses a node from outside (a word clicked in the text).
 */
function endPicker(graphs, onChange) {
  const made = graphs.filter(Boolean);
  const where = h('select', { class: 'fx-end-where' }, h('option', { value: '', text: t('fxPickSent') }),
    h('option', { value: 'const', text: t('fxAConstant') }),
    made.map((g) => h('option', { value: String(g.index), text: t('fxOtherSent', { n: g.index }) })));
  const what = h('select', { class: 'fx-end-what' });
  const fill = () => {
    const g = made.find((x) => String(x.index) === where.value);
    what.replaceChildren(h('option', { value: '', text: t('fxPick') }),
      ...(where.value === 'const' ? CONSTANTS.map((c) => h('option', { value: c, text: t(`fxConst.${c}`) }))
        : g ? g.nodes.filter((n) => n.concept !== 'name').map((n) => h('option', { value: n.var, text: nodeText(n) })) : []));
  };
  where.addEventListener('change', () => { fill(); onChange(); });
  what.addEventListener('change', onChange);
  fill();
  const el = h('span', { class: 'fx-end-pick' }, where, what);
  return {
    el,
    get value() { return what.value; },
    set(v) {
      where.value = String(sentenceOfVar(v) || 'const');
      fill();
      what.value = v;
      onChange();
    },
  };
}

/**
 * Every relation of the document that reaches across sentences (temporal, coref), each group in a
 * pane of its own (`.fx-rel-rows`, which whoever lays them out lets scroll) and in the order of
 * the sentences, each row saying its sentence (`data-s`); they are changed and removed as in a
 * sentence. A new one names any two nodes of the document, picked from the menus or by clicking
 * their words in the text (`offer(variable)`: the text hands a clicked node to the end being
 * filled; false when no end is waiting for one). It is kept with the later of its two sentences.
 *
 * graphs: each sentence's graph (null for a sentence that has none yet).
 */
export function documentRelations(graphs, { onHover = null, onJump = null, open = false, onToggle = null } = {}) {
  const made = graphs.filter(Boolean);
  const groups = ACROSS.map((group) => {
    const rows = made.flatMap((g) => g.doc.filter((r) => r.group === group).map((r) => relationRow(r, g.index, { edit: true, here: null, onHover, onJump })));
    return h('div', { class: 'fx-rel-group', 'data-group': group },
      h('div', { class: 'fx-rel-name' }, groupName(group), h('span', { class: 'fx-rel-count', text: ` ${rows.length}` })),
      h('div', { class: 'fx-rel-rows' }, rows.length ? rows : h('div', { class: 'note', text: t('fxGroupNone') })));
  });

  // a new relation: the end last touched is the one a clicked word fills
  let active = null;
  const shown = () => onHover?.([a.value, b.value].filter(isNode));
  const a = endPicker(graphs, shown);
  const b = endPicker(graphs, shown);
  const mark = (end) => {
    active = end;
    a.el.classList.toggle('active', end === a);
    b.el.classList.toggle('active', end === b);
  };
  a.el.addEventListener('focusin', () => mark(a));
  b.el.addEventListener('focusin', () => mark(b));
  const { group, label } = groupAndLabel(ACROSS);
  const add = h('button', { class: 'btn sm primary fx-rel-add-doc', text: t('fxAdd'), onclick: () => {
    if (!a.value || !b.value) { toast(t('fxNeedEnds'), 5000); return; }
    const sentences = [a.value, b.value].map(sentenceOfVar).filter(Boolean);
    if (!sentences.length) { toast(t('fxNeedNode'), 5000); return; }
    // kept with the later sentence: its document step may name the nodes of the ones before it
    relationChanged(() => py('add_doc_relation', { i: Math.max(...sentences) - 1, group: group.value, source: a.value, relation: label.value, target: b.value }));
  } });
  const form = h('details', { class: 'fx-rel-add', open },
    h('summary', { text: t('fxAddRel') }),
    h('div', { class: 'note', text: t('fxAddDocHelp') }),
    h('div', { class: 'fx-rel-form' }, group, a.el, label, b.el, add));
  form.addEventListener('toggle', () => { if (form.open && !active) mark(a); onToggle?.(form.open); });
  if (open) mark(a);

  return {
    el: h('div', { class: 'fx-rels fx-doc-rels' }, groups, form),
    /** A node clicked in the text goes to the end being filled, then the other end waits. */
    offer(v) {
      if (!form.open || !active) return false;
      active.set(v);
      mark(active === a ? b : a);
      return true;
    },
  };
}
