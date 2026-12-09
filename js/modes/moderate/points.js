/**
 * Adjudicate mode: the points of the sentence on screen, each explained. A point says what
 * differs and where, what each annotator has there (alike readings together, the one the merged
 * version has marked), how it was settled (its mode, in the mode's colour) and by whom, and why.
 * The adjudicator takes another reading, or keeps what is there, with one click.
 */

import { h, clear } from '../../infra/dom.js';
import { S } from '../../state/session.js';
import { changeLine } from '../../components/change-line.js';
import { t } from '../../i18n/index.js';
import { ui, session, standing, readingsOf, modelName } from './state.js';
import { decide } from './work.js';

const said = (text) => (text === null || text === undefined || text === '' ? t('moNothing') : text);

function pointCard(s, i, p, k, mode, busy) {
  const live = standing(s, i, p);
  const { groups, none } = readingsOf(p);
  const mine = groups.some((g) => g.key === p.current.key);
  const row = (g) => {
    const on = g.key === p.current.key;
    // the changes that give the draft this reading: any one of those who share it
    const from = g.names.find((n) => p.take[n]?.length);
    const why = g.names.map((n) => p.why?.[n]).find(Boolean);
    return h('div', { class: `md-reading${on ? ' on' : ''}` },
      h('span', { class: 'md-who', text: g.names.join(' · ') }),
      h('span', { class: 'md-what', text: said(g.text) }),
      on ? h('span', { class: 'md-now', title: t('moNowTitle'), text: '✓' })
        : from ? h('button', { class: 'btn sm md-take', disabled: busy, title: p.take[from].map(changeLine).join('\n'), text: t('moTake'),
          onclick: () => decide(i, [{ id: p.id, take: from, ops: p.take[from], by: 'person' }]) })
          : h('span', { class: 'note md-blocked', title: why || '', text: t('moByHand') }));
  };
  const who = live ? (live.by === 'model' ? t('moByModel', { model: modelName(live.model) }) : t('moByPerson')) : mode === 'human' ? t('moByPerson') : '';
  return h('li', { class: `md-point m-${mode}`, 'data-k': k, 'data-id': p.id },
    h('div', { class: 'md-point-head' },
      h('span', { class: `md-mode m-${mode}`, title: t(`moModeHelp.${mode}`), text: t(`moMode.${mode}`) }),
      h('span', { class: 'md-kind', text: t(`moKind.${p.kind}`) }),
      p.where ? h('span', { class: 'md-where', text: p.where }) : null,
      who ? h('span', { class: 'note md-by', text: who }) : null),
    h('div', { class: 'md-readings' }, groups.map(row),
      // what the draft has is nobody's reading: written by the model, or by the adjudicator
      mine ? null : h('div', { class: 'md-reading on own' }, h('span', { class: 'md-who', text: t('moDraft') }), h('span', { class: 'md-what', text: said(p.current.text) }),
        h('span', { class: 'md-now', text: '✓' })),
      none.length ? h('div', { class: 'note md-abstain', text: t('moAbstain', { who: none.join(' · ') }) }) : null),
    live?.why ? h('div', { class: 'md-why', text: live.why }) : null,
    live?.failed ? h('div', { class: 'err md-failed', text: t('moFailed', { why: live.failed }) }) : null,
    live?.take === 'unsure' ? h('div', { class: 'warn md-unsure', text: t('moUnsure') }) : null,
    mode === 'open' ? h('div', { class: 'row' }, h('button', { class: 'btn sm md-keep', disabled: busy, title: t('moKeepTitle'), text: t('moKeep'),
      onclick: () => decide(i, [{ id: p.id, take: 'keep', by: 'person', why: live?.why || '' }]) })) : null);
}

/** The points of the sentence on screen (d: sentence.js loadDetail), with each one's mode. */
export function drawPoints(el, d, modes) {
  const s = session();
  const busy = Boolean(ui.busy) || S.running > 0;
  const verdict = s.verdicts?.[d.i];
  const left = modes.filter((m) => m === 'open').length;
  const was = el.scrollTop;
  clear(el,
    h('div', { class: 'md-points-head' }, h('strong', { text: t('moPoints', { n: d.points.length }) }),
      h('span', { class: left ? 'warn' : 'md-decided', text: d.points.length ? (left ? t('moLeft', { n: left }) : t('moNoneLeft')) : '' })),
    verdict?.summary ? h('div', { class: 'md-summary' }, h('span', { class: 'md-kind', text: t('moModel') }), ' ', verdict.summary) : null,
    d.error ? h('div', { class: 'err', text: d.error }) : null,
    d.points.length ? h('ol', { class: 'md-point-list' }, d.points.map((p, k) => pointCard(s, d.i, p, k, modes[k], busy)))
      : h('div', { class: 'note md-no-points', text: t('moNoPoints') }));
  el.scrollTop = was;
}
