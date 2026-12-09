/**
 * The chat that changes graphs: a person says what is wrong, with the sentence on screen or all
 * over the document (user_panel global_change is given the whole document and which sentence is
 * on screen); each change proposed says its sentence, is shown in colour on that sentence
 * (S.preview: whoever draws the sentence draws it), picked, and applied. The expert mode and the
 * Adjudicate mode both have one.
 *
 *   createChat({total, go})   total(): how many sentences; go(i): sentence i on screen
 *     .skeleton()             the chat's element (made once)
 *     .draw(el)               its log and its box, drawn again
 *     .preview()              the picked changes of the sentence on screen, tried and drawn
 *     .apply() .discard()     the proposal being decided, applied or dropped
 *     .name(g, v)             a node named in the box (a click on the drawing)
 *     .reset()                another document: nothing said yet
 *     .state                  {log, proposal, thinking, previewed}
 */

import { h, clear } from '../infra/dom.js';
import { S, render } from '../state/session.js';
import { runPanel, applyPanel, panelKey, CHANGE } from '../state/panel.js';
import { py } from '../infra/py.js';
import { changeLine } from './change-line.js';
import { t } from '../i18n/index.js';
import './edit-strings.js';

export function createChat({ total, go }) {
  const c = {
    log: [],                // {who: 'me' | 'ai' | 'note', text, item, proposal}
    proposal: null,         // the one being decided: {id, name, item, summary, changes, picked, results, tools}
    thinking: false,
    previewed: '',          // what the preview on screen was made from
  };
  const docKey = () => `${S.skillset}|${S.doc}`;

  /** The sentence (0-based) a change of a whole-document proposal is about. */
  function sentenceOf(change) {
    const said = Number(change.sentence);
    if (Number.isInteger(said) && said >= 1) return said - 1;
    const m = /"s(\d+)[A-Za-z]/.exec(JSON.stringify(change));
    return m ? Number(m[1]) - 1 : -1;
  }

  /** The sentence a change is about: the one it says, else the one that was on screen when it was asked for. */
  const whereOf = (p, k) => { const at = sentenceOf(p.changes[k]); return at >= 0 && at < total() ? at : p.item; };
  const pickedAt = (p, i) => p.changes.map((_, k) => k).filter((k) => p.picked[k] && whereOf(p, k) === i);
  const sentencesOf = (p) => [...new Set(p.changes.map((_, k) => (p.picked[k] ? whereOf(p, k) : -1)).filter((i) => i >= 0))].sort((a, b) => a - b);

  /** The picked changes of the shown sentence, tried on its graph and drawn in colour (nothing is changed). */
  async function preview() {
    const p = c.proposal;
    const i = S.item;
    const idx = p ? pickedAt(p, i) : [];
    const made = `${docKey()}|${i}|${S.graphStamp}|${p ? p.id : ''}|${idx.join(',')}`;
    if (made === c.previewed) return;
    c.previewed = made;
    if (!idx.length) {
      if (S.preview?.key === panelKey(i)) { S.preview = null; render(); }
      return;
    }
    try {
      const pv = await py('preview_changes', { i, name: p.name, changes: idx.map((k) => p.changes[k]) });
      if (c.previewed !== made) return;
      pv.applied.forEach((a, n) => p.results.set(idx[n], a));
      S.preview = { key: panelKey(i), lines: pv.lines, graph: pv.graph, docLines: pv.doc_lines || null, n: idx.length, stamp: Date.now() };
    } catch (err) {
      idx.forEach((k) => p.results.set(k, { ok: false, why: err.message }));
      if (S.preview?.key === panelKey(i)) S.preview = null;
    }
    render();
  }

  function discard() {
    if (!c.proposal) return;
    c.proposal.closed = t('fxDiscarded');
    c.proposal = null;
    if (S.preview) S.preview = null;
    render();
  }

  async function send(text) {
    const item = S.item;
    if (c.proposal) discard();
    c.log.push({ who: 'me', text, item });
    c.thinking = true;
    render();
    try {
      const r = await runPanel(CHANGE, item, text);
      const changes = Array.isArray(r?.output?.changes) ? r.output.changes : [];
      const p = { id: Date.now(), name: CHANGE, item, summary: r?.output?.summary || '', changes,
        picked: changes.map(() => true), results: new Map(), tools: r?.tool_calls || [] };
      c.log.push({ who: 'ai', proposal: p });
      c.proposal = changes.length ? p : null;
    } catch (err) {
      c.log.push({ who: 'note', text: `${t('error')}: ${err.message}` });
    }
    c.thinking = false;
    render();
  }

  async function apply() {
    const p = c.proposal;
    if (!p || S.running) return;
    let ok = 0;
    let n = 0;
    const problems = [];
    c.proposal = null;
    for (const i of sentencesOf(p)) {
      const idx = pickedAt(p, i);
      n += idx.length;
      try {
        const r = await applyPanel(p.name, i, idx.map((k) => p.changes[k]));
        r.applied.forEach((a, m) => p.results.set(idx[m], a));
        ok += r.applied.filter((a) => a.ok).length;
        problems.push(...r.problems);
      } catch (err) {
        idx.forEach((k) => p.results.set(k, { ok: false, why: err.message }));
        problems.push(err.message);
      }
    }
    p.closed = `${t('fxApplied', { ok, n })}${problems.length ? ` ${problems.slice(0, 3).join(t('listSep'))}` : ''}`;
    S.preview = null;
    render();
  }

  function proposalView(p) {
    const live = p === c.proposal;
    const n = p.picked.filter(Boolean).length;
    const sentences = sentencesOf(p).length;
    return h('div', { class: 'fx-proposal' },
      h('div', { text: p.summary || (p.changes.length ? '' : t('fxNoChanges')) }),
      p.changes.length ? h('div', { class: 'change-list' }, p.changes.map((change, k) => {
        const at = whereOf(p, k);
        const res = p.results.get(k);
        const box = h('input', { type: 'checkbox', checked: p.picked[k], disabled: !live });
        box.addEventListener('change', () => { p.picked[k] = box.checked; c.previewed = ''; render(); });
        // a change of a whole-document proposal is looked at in its own sentence
        const jump = at >= 0
          ? h('button', { class: `btn sm link fx-jump${at === S.item ? ' here' : ''}`, title: t('fxJump', { n: at + 1 }), text: t('fxOtherSent', { n: at + 1 }), onclick: () => go(at) }) : null;
        return h('div', { class: `change-item${res && !res.ok ? ' failed' : ''}${at === S.item ? ' here' : ''}` },
          h('label', {}, box, jump, h('span', { class: 'change-op', text: changeLine(change) })),
          change.reason ? h('div', { class: 'note', text: change.reason }) : null,
          res && !res.ok ? h('div', { class: 'err', text: t('fxCannot', { why: res.why }) }) : null);
      })) : null,
      p.tools.length ? h('details', {}, h('summary', { class: 'note', text: t('fxTools', { n: p.tools.length }) }),
        p.tools.map((call) => h('div', { class: 'note mono', text: `${call.tool}(${JSON.stringify(call.args)})` }))) : null,
      live ? h('div', { class: 'row' },
        h('button', { class: 'btn primary fx-apply', disabled: !n || S.running > 0,
          text: sentences > 1 ? t('fxApplyDoc', { n, k: sentences }) : t('fxApply', { n }), onclick: apply }, h('kbd', { text: 'Enter' })),
        h('button', { class: 'btn fx-discard', text: t('fxDiscard'), onclick: discard })) : null,
      p.closed ? h('div', { class: 'note fx-closed', text: p.closed }) : null);
  }

  function draw(el) {
    const log = el.querySelector('.fx-log');
    const tag = (e) => t('fxAsked', { n: e.item + 1 });
    clear(log, c.log.map((e) => (e.who === 'me' ? h('div', { class: 'fx-turn me' }, h('span', { class: 'fx-tag', text: tag(e) }), h('div', { text: e.text }))
      : e.who === 'ai' ? h('div', { class: 'fx-turn ai' }, proposalView(e.proposal))
        : h('div', { class: 'fx-turn note err', text: e.text }))),
    c.thinking ? h('div', { class: 'loading' }, h('span', { class: 'spinner' }), t('fxThinking')) : null);
    log.scrollTop = log.scrollHeight;
    const area = el.querySelector('textarea');
    area.placeholder = t('fxSay');
    area.disabled = c.thinking;
    el.querySelector('.fx-chat-title').textContent = t('fxChat');
    el.querySelector('.fx-chat-help').textContent = t('fxChatHelp');
  }

  function skeleton() {
    const area = h('textarea', { rows: 3, class: 'fx-say' });
    area.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229 || e.key !== 'Enter' || e.shiftKey) return;
      e.preventDefault();
      const text = area.value.trim();
      if (!text || c.thinking || S.running > 0) return;
      area.value = '';
      send(text);
    });
    return h('aside', { class: 'fx-chat' },
      h('div', { class: 'fx-chat-head' }, h('strong', { class: 'fx-chat-title' }), h('span', { class: 'note fx-chat-help' })),
      h('div', { class: 'fx-log' }), area);
  }

  /** Clicking a node of the graph names it in the chat box. */
  function name(g, v) {
    const n = g.nodes.find((x) => x.var === v);
    const area = document.querySelector('#focus .fx-say');
    if (!n || !area) return;
    area.value += `${area.value && !/\s$/.test(area.value) ? ' ' : ''}${v}（${n.words || n.concept}）`;
    area.focus();
  }

  function reset() {
    Object.assign(c, { log: [], proposal: null, thinking: false, previewed: '' });
  }

  return { state: c, skeleton, draw, preview, apply, discard, name, reset };
}

/** A proposal's lines as the bridge marks them ([{t, m}]: added, deleted, changed), one line a block. */
export const markedLines = (list) => list.map((ln) => h('span', { class: 'mk-line' }, ln.map((x) => (x.m ? h('span', { class: `mk-${x.m}`, text: x.t }) : x.t))));
