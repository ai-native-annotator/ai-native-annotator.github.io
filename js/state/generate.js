/**
 * Whole sentences written at once: the document in one answer (expert mode), one sentence
 * again, or wave 0 run for every sentence in turn. Each sentence is put where wave 0 puts it and
 * loaded into the waves after it, so every step can still be looked at, re-run or changed.
 */

import { py } from '../infra/py.js';
import { modelFor } from '../services/models/index.js';
import { KEYS, readJson, writeJson } from '../infra/local.js';
import { t } from '../i18n/index.js';
import { S, GENERATE_WAVE, changed, refresh, render, status } from './session.js';
import { drive, guarded, nextStep } from './runner.js';
import { askPanel } from './panel.js';

/** Seconds one sentence takes to generate, per model, as measured in this browser (a guess before that). */
const RATE_GUESS = 20;

/**
 * The whole document generated (user_panel umr_generate_doc), from sentence `from` on: the model is
 * asked for all of it in one answer, each sentence put where wave 0 would have put it and loaded
 * into the waves after it. An answer that stops short (a sentence left out, one that cannot be
 * loaded, an answer cut off) is followed by a request for the rest, from the first sentence still
 * missing, given all that is there by then; it stops when a request adds nothing twice in a row.
 * Returns {made, error}. A failure is also kept in localStorage (KEYS.lastError), to be
 * looked at afterwards.
 *
 * S.generating says how far it is, for a progress bar: the sentences being written now
 * (from..upto), how many are done (of `count`), when it and this answer started, how many
 * things the model has looked up for this answer, and the seconds a sentence takes.
 */
export async function generateDocument(from = 0) {
  return guarded(async (signal) => {
    const total = S.desc.doc.sents.length;
    const model = modelFor('generate');
    const rates = readJson(KEYS.generateRate);
    const upto = total - 1;
    const progress = { from, upto, total, first: from, count: total - from, done: 0, started: Date.now(), since: Date.now(),
      tools: 0, rate: rates[model] || RATE_GUESS };
    let error = '';
    let empty = 0;              // requests in a row that added no sentence
    try {
      for (let i = from; i < total && !S.cancel;) {
        Object.assign(progress, { from: i, upto, since: Date.now(), tools: 0 });
        S.generating = progress;
        render();
        let problem = '';
        let made = 0;
        try {
          const r = await askPanel('umr_generate_doc', i, signal, { upto, onTool: () => { progress.tools++; } });
          const res = await py('distribute_generated', { sentences: r.output?.sentences || [], model: r.model });
          made = res.made.length;
          if (res.errors.length) problem = t('genAllStopped', { n: res.errors[0].index, e: res.errors[0].error });
          else if (made < upto - i + 1) problem = t('genAllStopped', { n: i + made + 1, e: t('genMissing') });
        } catch (err) {
          if (S.cancel || err?.name === 'AbortError' || [401, 402, 403].includes(err?.status)) throw err;   // asking again would not help
          problem = err.message;
        }
        if (made) {
          // how long a sentence took, kept for the next estimate (the last answers count most)
          const took = (Date.now() - progress.since) / 1000 / made;
          progress.rate = rates[model] ? (rates[model] + took) / 2 : took;
          rates[model] = progress.rate;
          writeJson(KEYS.generateRate, rates);
        }
        progress.done += made;
        i += made;
        changed();
        await refresh({ detail: false });
        empty = made ? 0 : empty + 1;
        if (problem && (empty >= 2 || i >= total)) { error = i >= total ? '' : problem; break; }
        if (problem) status(`${problem} · ${t('genRetry')}`);
      }
    } catch (err) {
      error = err.message;
    } finally {
      S.generating = null;
    }
    if (error) writeJson(KEYS.lastError, { at: new Date().toISOString(), what: 'umr_generate_doc', model, doc: S.doc, sentences: total, done: progress.done, error });
    status(error ? `${t('error')}: ${error}` : S.cancel ? t('stopped') : t('genAllDone', { n: progress.done }));
    await refresh();
    return { made: progress.done, error };
  });
}

/**
 * One sentence written again by wave 0 (its umr_generate step, with the person's hint when there
 * is one), checked, loaded into the waves after it and confirmed. Returns the error, or ''.
 */
export async function regenerateSentence(i, hint) {
  return guarded(async (signal) => {
    let error = '';
    try {
      const ep = await py('episode', { w: GENERATE_WAVE, i });
      const node = ep.started && !ep.error ? ep.nodes.find((n) => n.skill === 'umr_generate') : null;
      if (node) {
        const r = await drive(GENERATE_WAVE, i, node.id, signal, hint ? { hint } : {});
        if (r.status === 'error') error = r.error || t('error');
        else await py('confirm', { w: GENERATE_WAVE, i, nid: node.id });
      }
      if (!error) error = await generateItem(GENERATE_WAVE, i, signal);
    } catch (err) {
      error = err.message;
    }
    changed();
    status(error ? `${t('error')}: ${error}` : t('ready'));
    await refresh();
    return error;
  });
}

/** Item i of wave 0 run to its end, each step confirmed as it finishes. Returns the error, or ''. */
async function generateItem(w, i, signal) {
  for (let round = 0; round < 8; round++) {
    const r = await nextStep(w, i, signal);
    const done = r.ran ? [r.ran] : r.awaiting || [];
    if (r.ran && r.status === 'error') return r.error || t('error');
    if (!done.length) return r.error || '';
    for (const nid of done) await py('confirm', { w, i, nid });
    changed();
  }
  return '';
}

/**
 * Wave 0 for the whole document: each sentence in turn is generated and converted, and each step
 * is confirmed as it finishes (the person asked for the whole document at once; every step can
 * still be looked at, re-run or changed after). Stops at the first step in error.
 */
export async function generateAll(w = GENERATE_WAVE) {
  return guarded(async (signal) => {
    const items = await py('items', { w });
    let made = 0;
    for (const it of items) {
      if (S.cancel) break;
      const error = await generateItem(w, it.index, signal).catch((err) => err.message);
      if (error) { status(t('genAllStopped', { n: it.index + 1, e: error })); await refresh(); return made; }
      made++;
      if (w === S.wave) await refresh({ detail: false });
    }
    status(S.cancel ? t('stopped') : t('genAllDone', { n: made }));
    await refresh();
    return made;
  });
}
