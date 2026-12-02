/** Jev, TypeSafe's judgment model: a step's closed questions, answered in batches. */

import { JEV_VIA, keys, settings } from './settings.js';
import { post, withRetry } from './http.js';

const jevCache = new Map();

/** Answers keyed like `questions`, in Jev's shape (from Jev, through TypeSafe or OpenRouter). */
export async function jev(state, questions, { signal } = {}) {
  const ids = Object.keys(questions || {});
  if (!ids.length) return {};
  const { via, batch } = settings().jev;
  const cfg = { ...JEV_VIA[via], via, batch };
  const cacheKey = JSON.stringify([cfg.model, state, questions]);
  if (jevCache.has(cacheKey)) return jevCache.get(cacheKey);
  const pieces = [];
  for (let k = 0; k < ids.length; k += cfg.batch) {
    pieces.push(Object.fromEntries(ids.slice(k, k + cfg.batch).map((id) => [id, questions[id]])));
  }
  const answers = Object.assign({}, ...(await Promise.all(pieces.map((q) => askJev(state, q, cfg, signal)))));
  for (const id of Object.keys(answers)) answers[id] = { ...answers[id], by: 'jev' };
  jevCache.set(cacheKey, answers);
  return answers;
}

async function askJev(state, questions, cfg, signal) {
  const key = keys()[cfg.key];
  if (!key) throw new Error(`No ${cfg.via === 'typesafe' ? 'TypeSafe' : 'OpenRouter'} key for Jev: add it in Settings (⚙), or let Jev go through the other.`);
  // src/jev.py: servers other than TypeSafe refuse an empty option description
  const qs = cfg.url.includes('typesafe') ? questions : Object.fromEntries(Object.entries(questions).map(([k, q]) => [k,
    q.type === 'choice' && q.criteria && typeof q.criteria === 'object'
      ? { ...q, criteria: Object.fromEntries(Object.entries(q.criteria).map(([o, d]) => [o, d || o])) } : q]));
  const data = await withRetry(() => post(cfg.url, {
    'content-type': 'application/json', authorization: `Bearer ${key}`,
  }, { model: cfg.model, state, questions: qs }, signal, 'Jev'));
  const missing = Object.keys(questions).filter((k) => !(k in (data.answers || {})));
  if (missing.length) throw new Error(`Jev left out ${missing.join(', ')}`);
  return data.answers;
}
