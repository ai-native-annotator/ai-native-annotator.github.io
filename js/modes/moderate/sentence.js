/**
 * Adjudicate mode, one sentence, in columns side by side:
 *
 *   each annotator's own annotation of it (a column that folds), to read: where it differs is
 *   coloured by how that point was settled, plainly where the merged version took this reading
 *   and struck through where it did not;
 *
 *   the suggested annotation: the merged version's sentence as it is now, which starts as the
 *   base annotator's and becomes what the model decided. It is changed by hand exactly as in the
 *   expert mode (components/umr-edit.js: a click on a concept, a relation's label, an attribute;
 *   its drawing; its document-level relations), and a change proposed in the chat is drawn on it.
 *
 * The points themselves are explained beside it (points.js).
 */

import { h, clear } from '../../infra/dom.js';
import { S, render, sentenceGraph } from '../../state/session.js';
import { py } from '../../infra/py.js';
import { panelKey } from '../../state/panel.js';
import { graphPanel } from '../../components/graph-panel.js';
import { relationsBlock } from '../../components/relations.js';
import { markedLines } from '../../components/change-chat.js';
import { sentenceLine, light, spanOf, editableUmr, umrText, docText, editConcept, editSpan, editAttr, editRole, closeBox } from '../../components/umr-edit.js';
import { currentChoice } from '../../services/models/index.js';
import { t } from '../../i18n/index.js';
import { ui, session, SCORES, pct, total, names, baseOf, differing, standing, modeOf, openAt, modelName } from './state.js';
import { go, chat, take, adjudicate, decide } from './work.js';
import { marker } from './marks.js';

/** The sentence on screen: its points with every annotator's text of it, and the draft's graph. Null while it is fetched. */
export async function loadDetail() {
  const i = S.item;
  const key = `${S.doc}|${i}|${S.graphStamp}`;
  if (ui.detail?.key === key) return ui.detail;
  if (ui.loading === key) return null;
  ui.loading = key;
  let detail;
  try {
    const [res, g] = await Promise.all([py('iaa_points', { i }), sentenceGraph(i).catch(() => null)]);
    detail = { key, i, points: res.points, texts: res.texts, g };
  } catch (err) {
    detail = { key, i, points: [], texts: {}, g: null, error: err.message };
  }
  if (ui.loading === key) ui.loading = '';
  if (key !== `${S.doc}|${S.item}|${S.graphStamp}`) return null;      // something else is on screen by now
  ui.detail = detail;
  return detail;
}

/** Each point's mode, in the order of the points. */
export const modesOf = (s, d) => d.points.map((p) => modeOf(p, standing(s, d.i, p)));

function agreement() {
  return h('details', { class: 'md-agreement', open: ui.agreement, ontoggle: (e) => { ui.agreement = e.target.open; } },
    h('summary', { text: t('moAgreement', { n: ui.summary.count }) }),
    h('table', { class: 'legend md-table', title: t('moAncast') },
      h('thead', {}, h('tr', {}, h('th', {}), SCORES.map((k) => h('th', { text: t(`mo${k[0].toUpperCase()}${k.slice(1)}`) })), h('th', { text: t('moSame') }), h('th', { text: t('moSentF') }))),
      h('tbody', {}, ui.summary.pairs.map((p) => h('tr', {},
        h('td', { text: `${p.a} · ${p.b}` }), SCORES.map((k) => h('td', { text: pct(p[k]) })), h('td', { text: `${p.same}/${ui.summary.count}` }),
        h('td', { text: pct(p.sentences[S.item]?.f) }))))),
    h('div', { class: 'note', text: t('moAncast') }));
}

/** One annotator's column: the annotation as that annotator wrote it (variables renamed to the draft's where the nodes correspond). */
function annotatorColumn(s, d, a, modes) {
  const i = d.i;
  const folded = ui.folded.has(a.name);
  const fold = h('button', { class: 'btn sm ghost md-fold', title: t(folded ? 'moUnfold' : 'moFold'), text: folded ? '▸' : '◂',
    onclick: () => { if (folded) ui.folded.delete(a.name); else ui.folded.add(a.name); ui.drawn = ''; render(); } });
  const isBase = baseOf(s, i) === a.name;
  if (folded) return h('section', { class: 'md-col md-annot folded', 'data-name': a.name, onclick: (e) => { if (e.target === e.currentTarget) fold.click(); } }, fold, h('span', { class: 'md-col-name', text: a.name }));
  const text = d.texts[a.name] || { graph: '', document: '' };
  const m = marker(d.points, modes, a.name);
  const has = Boolean(text.graph);
  const body = h('pre', { class: 'block md-text' }, has ? umrText(text.graph, { decorate: m.decorate }) : h('span', { class: 'note', text: t('moNoBase') }),
    h('span', { class: 'fx-umr-doc' }, '\n\n', docText(text.document, { decorate: m.decorate })));
  m.paint();
  // how many of the points this annotator has a reading of went this annotator's way
  const voted = d.points.filter((p) => p.readings[a.name]).length;
  const won = d.points.filter((p, k) => p.readings[a.name] && modes[k] !== 'open' && p.readings[a.name].key === p.current.key).length;
  return h('section', { class: `md-col md-annot${isBase ? ' md-base' : ''}`, 'data-name': a.name },
    h('header', { class: 'row' }, fold, h('strong', { class: 'md-col-name', text: a.name }),
      isBase ? h('span', { class: 'badge md-base-badge', title: t('moBaseOfSentence'), text: t('moBase') }) : null,
      a.url ? h('a', { class: 'note', href: a.url, target: '_blank', rel: 'noopener', text: a.number ? `#${a.number}` : t('moBranch', { name: a.branch }) }) : null,
      h('span', { class: 'grow' }),
      voted ? h('span', { class: 'note md-won', title: t('moWonTitle'), text: `${won}/${voted}` }) : null),
    body,
    has && !isBase ? h('div', { class: 'row' }, h('button', { class: 'btn sm md-use', disabled: Boolean(ui.busy) || S.running > 0, title: t('moUseTitle'), text: t('moUse', { who: a.name }),
      onclick: () => take(i, a.name) })) : null);
}

/** The suggested annotation: the draft's sentence, changed where it is written and where it is drawn. */
function draftColumn(s, d, modes) {
  const { i, g } = d;
  const verdict = s.verdicts?.[i];
  const head = h('header', { class: 'row' }, h('strong', { class: 'md-col-name', text: t('moDraft') }),
    h('span', { class: 'note', text: verdict ? t('moDraftBy', { model: modelName(verdict.model) }) : t('moDraftFrom', { who: baseOf(s, i) }) }));
  if (!g?.penman) return h('section', { class: 'md-col md-draft' }, head, h('div', { class: 'note', text: d.error || t('moNoBase') }));
  const pv = S.preview?.key === panelKey(i) ? S.preview : null;
  const m = marker(d.points, modes, '');
  // a change proposed in the chat is drawn on it in colour, as anywhere in the page
  const text = h('pre', { class: `block md-text${pv ? ' penman-preview' : ''}` }, pv ? markedLines(pv.lines) : editableUmr(g, { decorate: m.decorate }),
    pv?.docLines ? h('span', { class: 'fx-umr-doc fx-doc-preview' }, '\n', markedLines(pv.docLines))
      : h('span', { class: 'fx-umr-doc' }, '\n\n', docText(g.document, { decorate: m.decorate })));
  m.paint();
  const byVar = new Map(g.nodes.map((n) => [n.var, n]));
  const open = (name, summary, body) => h('details', { class: `fx-${name}`, open: ui.open[name], ontoggle: (e) => { ui.open[name] = e.target.open; } }, h('summary', { text: summary }), body);
  return h('section', { class: 'md-col md-draft' }, head,
    pv ? null : h('div', { class: 'note fx-umr-help', text: t('fxUmrHelp') }),
    text,
    open('graph', t('fxGraph'), graphPanel(pv ? pv.graph : g, { onPick: (v) => chat.name(g, v), docRelations: false, help: t('fxGraphHelp'),
      ...(pv ? {} : { onConcept: (v, ev) => editConcept(g, v, ev), onSpan: (v, ev) => editSpan(g, v, ev), onAttr: (a, ev) => editAttr(i, a, ev), onEdge: (e, ev) => editRole(i, e, ev) }) })),
    open('rels', t('fxDoc'), relationsBlock(g, { edit: true, onHover: (vars) => light((vars || []).map((v) => spanOf(byVar.get(v))).filter(Boolean)) })));
}

/** The sentence on screen, drawn in `el` from what loadDetail() fetched. */
export function drawSentence(el, d) {
  const s = session();
  const i = d.i;
  const info = ui.summary.sentences[i];
  const modes = modesOf(s, d);
  const left = modes.filter((m) => m === 'open').length;
  const busy = Boolean(ui.busy) || S.running > 0;
  const asking = ui.asking.has(i);
  const model = currentChoice('adjudicate');
  const pending = differing().filter((k) => k !== i && openAt(k, s) > 0);
  const next = pending.find((k) => k > i) ?? pending[0];
  // the open points whose reading is the draft's already: keeping them all is one click
  const rest = d.points.filter((p, k) => modes[k] === 'open');
  const cols = el.querySelector('.md-cols');
  const was = cols ? [cols.scrollLeft, cols.scrollTop] : [0, 0];
  closeBox();
  clear(el,
    h('div', { class: 'fx-title' }, h('strong', { text: t('moSentence', { n: i + 1 }) }), h('span', { class: 'note', text: `/ ${total()}` }),
      h('span', { class: left ? 'warn md-state' : 'md-decided md-state', text: info.same && !d.points.length ? t('moAllSame') : left ? t('moLeft', { n: left }) : t('moNoneLeft') }),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn sm md-prev', disabled: i === 0, text: t('moPrev'), onclick: () => go(i - 1) }),
      h('button', { class: 'btn sm md-next', disabled: next === undefined, text: t('moNext'), onclick: () => go(next) })),
    sentenceLine(S.desc.doc.sents[i]?.index ?? i + 1, d.g?.tokens, info.text),
    agreement(),
    h('div', { class: 'row md-actions' },
      h('button', { class: 'btn primary md-ask', disabled: busy || asking || !d.points.length, title: t('moAskTitle', { model: model?.label || '' }),
        text: t(s.verdicts?.[i] ? 'moAskAgain' : 'moAsk'), onclick: () => adjudicate(i) }, asking ? h('span', { class: 'spinner sm' }) : null),
      rest.length ? h('button', { class: 'btn md-keep-all', disabled: busy, title: t('moKeepAllTitle'), text: t('moKeepAll', { n: rest.length }),
        onclick: () => decide(i, rest.map((p) => ({ id: p.id, take: 'keep', by: 'person' }))) }) : null,
      asking ? h('span', { class: 'note', text: t('moAsking', { n: i + 1 }) + (ui.asking.get(i) ? ` · ${t('moLooked', { n: ui.asking.get(i) })}` : '') }) : null,
      ui.failed[i] ? h('span', { class: 'err', text: ui.failed[i] }) : null),
    h('div', { class: 'md-cols', style: `--md-n:${names(s).length - ui.folded.size}` },
      s.annotators.map((a) => annotatorColumn(s, d, a, modes)), draftColumn(s, d, modes)));
  const now = el.querySelector('.md-cols');
  [now.scrollLeft, now.scrollTop] = was;
}
