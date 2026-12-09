/**
 * Adjudicate mode, the final document: every sentence of the merged version as it is now, with
 * every point coloured by how it was settled, and how many points each mode has. It is exported
 * as a .umr file from here; merging it into the repository is merge.js.
 */

import { h, clear, toast } from '../../infra/dom.js';
import { S, sentenceGraph } from '../../state/session.js';
import { exportAs } from '../../components/dialogs.js';
import { sentenceLine, umrText, docText } from '../../components/umr-edit.js';
import { t } from '../../i18n/index.js';
import { ui, session, MODES, total, baseOf, standing, modeOf, pointsAt, tally } from './state.js';
import { go } from './work.js';
import { marker } from './marks.js';

/** The modes, each in its colour, with how many points have it (counts: {mode: n}; none: no numbers). */
export function legend(counts = null) {
  return h('div', { class: 'md-legend' }, MODES.map((m) => h('span', { class: `md-mode m-${m}`, title: t(`moModeHelp.${m}`) },
    t(`moMode.${m}`), counts ? h('b', { text: String(counts[m] || 0) }) : null)));
}

/** Every sentence's graph, kept until the results change. */
async function graphsOf(key) {
  if (ui.whole?.key === key) return ui.whole.graphs;
  const graphs = await Promise.all([...Array(total()).keys()].map((i) => sentenceGraph(i).catch(() => null)));
  ui.whole = { key, graphs };
  return graphs;
}

export async function drawDocument(el) {
  const key = `${S.doc}|${S.graphStamp}`;
  if (ui.whole?.key !== key && !el.querySelector('.md-final')) clear(el, h('div', { class: 'loading' }, h('span', { class: 'spinner' }), '…'));
  const graphs = await graphsOf(key);
  if (ui.view !== 'document' || S.mode !== 'moderate' || key !== `${S.doc}|${S.graphStamp}`) return;
  const s = session();
  const counts = tally(s);
  const was = el.scrollTop;
  clear(el,
    h('div', { class: 'fx-title' }, h('strong', { text: t('moFinal') }), h('span', { class: 'note', text: t('moFinalNote') }), h('span', { class: 'grow' }),
      h('button', { class: 'btn sm md-export', text: t('moExport'), onclick: () => exportAs('umr').catch((err) => toast(err.message)) })),
    legend(counts),
    h('div', { class: 'md-final' }, graphs.map((g, i) => {
      const points = pointsAt(i) || [];
      const modes = points.map((p) => modeOf(p, standing(s, i, p)));
      const m = marker(points, modes, '');
      const left = modes.filter((x) => x === 'open').length;
      const row = h('section', { class: `md-final-row${left ? ' open' : ''}`, 'data-i': i },
        h('header', { class: 'row' },
          h('button', { class: 'btn sm link md-final-num', title: t('fxJump', { n: i + 1 }), text: t('moSentence', { n: i + 1 }), onclick: () => go(i) }),
          h('span', { class: 'note', text: ui.summary.sentences[i].same ? t('moSameShort') : t('moFromShort', { who: baseOf(s, i) }) }),
          points.length ? h('span', { class: left ? 'warn' : 'md-decided', text: left ? t('moLeft', { n: left }) : t('moSettled', { n: points.length }) }) : null),
        sentenceLine(S.desc.doc.sents[i]?.index ?? i + 1, g?.tokens, ui.summary.sentences[i].text),
        g?.penman ? h('pre', { class: 'block md-text' }, umrText(g.penman, { decorate: m.decorate }), h('span', { class: 'fx-umr-doc' }, '\n\n', docText(g.document, { decorate: m.decorate })))
          : h('div', { class: 'note', text: t('moNoBase') }));
      m.paint();
      return row;
    })));
  el.scrollTop = was;
}
