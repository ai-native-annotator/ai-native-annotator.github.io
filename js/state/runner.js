/**
 * Running steps. The bridge's step() either finishes a step (a rule) or says what it needs:
 *
 *   {need: "jev", state, questions}   -> models.jev() (kind: jev, i.e. sent_type)
 *                                         -> bridge.answer()  (repeat per round)
 *   {need: "llm", instructions, input, tools, schema}   (kind: agent: the skill.md prompt)
 *                                     -> models.llm() (tool calls run in the bridge)
 *                                         -> bridge.complete()  (one retry if the answer is invalid)
 *
 * until it is done. A step runs only when every finished step of its item has been confirmed
 * (or corrected) by the person: an item never runs on by itself. Different items can each run
 * their next step at the same time (runNextAll).
 */

import { py } from '../infra/py.js';
import { jev, llm, settings, modelFor } from '../services/models/index.js';
import { t } from '../i18n/index.js';
import { S, changed, refresh, render, selectNode, status, waveDesc } from './session.js';

// every model call (a Jev round, a Haiku call) takes a slot: at most `concurrency` at once,
// however many items and steps are running
let slotsBusy = 0;
const slotQueue = [];
export async function withSlot(fn) {
  if (slotsBusy >= Math.max(1, settings().concurrency)) await new Promise((r) => slotQueue.push(r));
  slotsBusy++;
  try {
    return await fn();
  } finally {
    slotsBusy--;
    slotQueue.shift()?.();
  }
}

/** Run one node to the end. Returns the bridge's final result. */
export async function drive(w, i, nid, signal, { hint } = {}) {
  let r = await py('step', { w, i, nid, ...(hint === undefined ? {} : { hint }) });
  const key = `${w}|${i}|${nid}`;
  const since = Date.now();
  // the step is shown at work (tree, item list, output pane) while a model answers it
  const working = (what) => { S.live.set(key, { ...what, since }); render(); };
  try {
    while (r.need) {
      if (S.cancel) throw new Error(t('stopped'));
      if (r.need === 'jev') {
        const n = Object.keys(r.questions || {}).length;
        working({ kind: 'jev', round: r.round, questions: n });
        status(t('running', { what: `${nid} ${r.skill} · Jev · ${t('round', { n: r.round })} · ${t('questions', { n })}` }));
        const answers = await withSlot(() => jev(r.state, r.questions, { signal }));
        r = await py('answer', { w, i, nid, answers });
      } else if (r.need === 'llm') {
        // the role the bridge names: wave 0's own (umr_generate) or the agent skills'
        const role = settings().roles[r.role] ? r.role : 'haiku';
        const model = modelFor(role);
        working({ kind: 'llm', model, retry: r.retry });
        status(t('running', { what: `${nid} ${r.skill} · ${model}${r.retry ? ' · retry' : ''}` }));
        const out = await withSlot(() => llm({
          role, system: r.system, instructions: r.instructions, input: r.input, tools: r.tools || [],
          schema: r.schema, signal, callTool: (name, args) => py('tool', { w, i, nid, name, args }),
        }));
        r = await py('complete', { w, i, nid, output: out, model });
      } else {
        throw new Error(`unknown need ${r.need}`);
      }
    }
  } catch (err) {
    await py('fail', { w, i, nid, error: err.message }).catch(() => {});
    throw err;
  } finally {
    if (S.live.delete(key)) render();
  }
  changed();
  return r;
}

let controller = null;

/** S.running, mirrored on <body data-running> so a test can wait for the page to settle. */
function busy(delta) {
  S.running += delta;
  document.body.dataset.running = String(S.running);
  document.body.classList.toggle('busy', S.running > 0);
}

/** One run at a time has the Stop button: fn(signal) runs under it. */
export async function guarded(fn) {
  busy(1);
  S.cancel = false;
  controller = controller || new AbortController();
  document.getElementById('btn-stop').hidden = false;
  document.getElementById('btn-next-all').disabled = true;
  try {
    return await fn(controller.signal);
  } finally {
    busy(-1);
    if (!S.running) {
      document.getElementById('btn-stop').hidden = true;
      document.getElementById('btn-next-all').disabled = false;
      controller = null;
      // buttons disabled while running come back; a run that ended with nothing selected
      // selects the item's first step, so the output and AI panes have something to show
      const first = S.episode?.nodes?.[0]?.id;
      if (!S.node && first) selectNode(first).catch(() => render());
      else render();
    }
  }
}

export function stop() {
  S.cancel = true;
  controller?.abort();
  status(t('stopped'));
}

/** Run (or re-run) one step; `hint` is the person's note that goes in after its input. */
export async function runNode(nid = S.node, { hint } = {}) {
  return guarded(async (signal) => {
    try {
      const r = await drive(S.wave, S.item, nid, signal, { hint });
      status(r.status === 'error' ? `${t('error')}: ${r.error}` : t('checkStep', { id: nid }));
      return r;
    } catch (err) {
      status(`${t('error')}: ${err.message}`);
      return null;
    } finally {
      await refresh({ detail: false });
      if (S.node) S.detail = await py('node', { w: S.wave, i: S.item, nid: S.node }).catch(() => null);
      render();
    }
  });
}

/**
 * Run the next step of item i of the current wave, if its finished steps are all confirmed:
 * starts the item when it has not been started. Returns {ran: id} | {awaiting: [ids]} |
 * {done: true} | {needs: [...]} | {error}.
 */
export async function nextStep(w, i, signal, onStart = null) {
  let ep = await py('episode', { w, i });
  // an item that was waiting for earlier waves is made again once they are there
  if (!ep.started || (ep.error && ep.needs?.length)) ep = await py('start', { w, i });
  if (ep.error) return ep.needs?.length ? { needs: ep.needs } : { error: ep.error };
  const nx = await py('next_step', { w, i });
  if (!nx.node) return nx;
  if (onStart) await onStart(nx.node);
  const r = await drive(w, i, nx.node, signal);
  return { ran: nx.node, status: r.status, error: r.error };
}

/** One step of the selected item; the step that ran is selected, for the person to check. */
export async function runNext(i = S.item) {
  return guarded(async (signal) => {
    try {
      // the step about to run is selected first, so the output pane shows it at work
      const r = await nextStep(S.wave, i, signal, async (nid) => {
        if (i !== S.item) return;
        await refresh({ detail: false });
        if (S.tab === 'graph') S.tab = 'output';
        await selectNode(nid);
      });
      if (r.awaiting) status(t('confirmFirst', { list: r.awaiting.join(', ') }));
      else if (r.running) status(t('running', { what: r.running.join(', ') }));
      else if (r.done) status(t('itemDone'));
      else if (r.needs) status(t('needs', { list: r.needs.map(([w, k]) => `${w} #${k + 1}`).join(', ') }));
      else if (r.error && !r.ran) status(r.error);
      else status(r.status === 'error' ? `${t('error')}: ${r.error}` : t('checkStep', { id: r.ran }));
      await refresh({ detail: false });
      if (r.ran && i === S.item) {
        if (S.tab === 'graph') S.tab = 'output';
        await selectNode(r.ran);
      }
    } catch (err) {
      status(`${t('error')}: ${err.message}`);
      await refresh();
    }
  });
}

/**
 * Every item of the wave runs its next step, several items at a time (the wave's `parallel`);
 * an item whose last step is not confirmed yet, or that is finished, is left alone.
 */
export async function runNextAll(w = S.wave) {
  return guarded(async (signal) => {
    const items = await py('items', { w });
    const tally = { ran: 0, errors: 0, awaiting: 0, done: 0, blocked: 0 };
    let next = 0;
    const worker = async () => {
      while (next < items.length && !S.cancel) {
        const i = items[next++].index;
        try {
          const r = await nextStep(w, i, signal);
          if (r.ran) { tally.ran++; if (r.status === 'error') tally.errors++; } else if (r.awaiting) tally.awaiting++;
          else if (r.done) tally.done++;
          else tally.blocked++;
        } catch {
          tally.ran++;
          tally.errors++;
        }
        if (w === S.wave) refresh({ detail: false });
      }
    };
    const width = Math.max(1, Math.min(waveDesc(w)?.parallel || 1, items.length));
    await Promise.all(Array.from({ length: width }, worker));
    status(S.cancel ? t('stopped') : t('allNextDone', tally));
    await refresh();
    return tally;
  });
}

/** The selected step's output is right. */
export async function confirmNode(nid = S.node) {
  busy(1);
  render();
  try {
    await py('confirm', { w: S.wave, i: S.item, nid });
    changed();
    await refresh();
  } finally {
    busy(-1);
  }
}

export async function confirmAndNext(nid = S.node) {
  await confirmNode(nid);
  await runNext();
}
