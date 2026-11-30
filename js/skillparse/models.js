/**
 * Model calls for index.html, as SkillParseUMR's Runner makes them (src/skill_callable.py):
 *
 *   kind: jev   (sent_type) its closed questions go to Jev, TypeSafe's judgment model, through
 *               OpenRouter's systemone endpoint (typesafe/jev-1.13), as src/jev.py sends them
 *   kind: agent (every other model skill) its skill.md prompt goes to Haiku, with the skill's tools;
 *               the answer comes back through the `final_result` output tool (src/agent.py)
 *
 *   jev(state, questions) -> answers in Jev's shape
 *   llm({role, system, instructions, input, tools, callTool, schema}) -> the final_result object
 *
 * Which model a role runs is chosen in the toolbar (a MODEL_CHOICES id); which service it goes
 * through is a setting per maker (settings().via): "auto" follows the keys filled in (the model's
 * own provider directly when that key is there, else OpenRouter, and OpenRouter again when the
 * direct call is refused), "direct" is the maker's own API only, "openrouter" OpenRouter only.
 * OpenAI's own API is called on /v1/responses (its reasoning models take function tools only
 * there). Jev goes through TypeSafe or OpenRouter, as Settings say.
 * Keys are kept in localStorage (`annotator_secrets`).
 * Calls go from the browser straight to the provider.
 */

import { readJson, writeJson } from './local.js';

const SECRETS = 'annotator_secrets';
const SETTINGS = 'skillparse_settings_v4';

export const ROLES = {
  haiku: 'The agent steps: every kind: agent skill (its skill.md prompt)',
  generate: 'Wave 0 (umr_generate): writes a whole sentence\'s UMR at once',
  reflect: 'Reflection (finds skill problems, proposes edits)',
};

/** The keys Settings asks for: the three model services, and TypeSafe's own (Jev). */
export const KEY_NAMES = ['openrouter', 'anthropic', 'openai', 'typesafe'];

/**
 * The models the toolbar offers, by the name each service knows them by: Anthropic's and
 * OpenAI's, each from the cheapest to the strongest. Every one also goes through OpenRouter.
 */
export const MODEL_CHOICES = [
  { id: 'haiku', label: 'Haiku 5.5', maker: 'anthropic', anthropic: 'claude-haiku-5-5', openrouter: 'anthropic/claude-haiku-5.5' },
  { id: 'sonnet', label: 'Sonnet 5.5', maker: 'anthropic', anthropic: 'claude-sonnet-5-5', openrouter: 'anthropic/claude-sonnet-5.5' },
  { id: 'opus', label: 'Opus 5.5', maker: 'anthropic', anthropic: 'claude-opus-5-5', openrouter: 'anthropic/claude-opus-5.5' },
  { id: 'fable', label: 'Fable 5.1', maker: 'anthropic', anthropic: 'claude-fable-5-1', openrouter: 'anthropic/claude-fable-5.1' },
  { id: 'luna', label: 'GPT-6 Luna', maker: 'openai', openai: 'gpt-6-luna', openrouter: 'openai/gpt-6-luna' },
  { id: 'terra', label: 'GPT-6.1 Terra', maker: 'openai', openai: 'gpt-6.1-terra', openrouter: 'openai/gpt-6.1-terra' },
  { id: 'sol', label: 'GPT-6.1 Sol', maker: 'openai', openai: 'gpt-6.1-sol', openrouter: 'openai/gpt-6.1-sol' },
  { id: 'astra', label: 'GPT-6 Astra', maker: 'openai', openai: 'gpt-6-astra', openrouter: 'openai/gpt-6-astra' },
];

/** Each role's model when none was picked: Haiku for the agent steps, Sol for wave 1, Sonnet for reflection. */
export const DEFAULT_CHOICE = { haiku: 'haiku', generate: 'sol', reflect: 'sonnet' };

/**
 * How a model is reached with the keys there are (`k`, the saved keys by default): its maker
 * directly when that key is filled in, else OpenRouter; null when no key reaches it.
 */
// services a direct call could not reach in this visit (blocked network, refused browser request):
// later calls go through OpenRouter instead
const unreachable = new Set();

/** How a maker's models may be reached: as the keys allow, its own API only, or OpenRouter only. */
export const VIA = ['auto', 'direct', 'openrouter'];

export function route(id, k = keys(), via = settings().via) {
  const c = MODEL_CHOICES.find((x) => x.id === id);
  if (!c) return null;
  const how = via?.[c.maker] || 'auto';
  const direct = how === 'openrouter' || (how === 'auto' && unreachable.has(c.maker) && k.openrouter) ? null : c.maker;
  const provider = [direct, how === 'direct' ? null : 'openrouter'].find((p) => p && c[p] && k[p]);
  return provider ? { provider, model: c[provider] } : null;
}

/** Which of MODEL_CHOICES a role runs now. */
export function currentChoice(role = 'haiku') {
  const id = settings().roles[role]?.choice || DEFAULT_CHOICE[role];
  return MODEL_CHOICES.find((c) => c.id === id) || null;
}

/** The model name a role's calls carry now (the service's own name), or the model's label with no key. */
export function modelFor(role = 'haiku') {
  const c = currentChoice(role);
  return (c && route(c.id)?.model) || c?.label || '';
}

/** Switch a role to one of MODEL_CHOICES; returns how it is reached now (or null: no key yet). */
export function pickModel(id, role = 'haiku') {
  if (!MODEL_CHOICES.some((c) => c.id === id)) return null;
  const cfg = settings();
  cfg.roles[role] = { choice: id };
  saveSettings(cfg);
  return route(id);
}

/** Jev through TypeSafe's own API (a TypeSafe key) or through OpenRouter (an OpenRouter key). */
export const JEV_VIA = {
  typesafe: { url: 'https://api.typesafe.ai/v1/systemone', model: 'jev-1.13', key: 'typesafe' },
  openrouter: { url: 'https://openrouter.ai/api/v1/systemone', model: 'typesafe/jev-1.13', key: 'openrouter' },
};

// models that refuse a forced tool call (tool_choice any / tool, OpenAI-style "required"): the
// answer is still asked for through final_result, with tool_choice auto and an instruction
const NO_FORCED_TOOL = /(opus-5[.-]5|sonnet-5[.-]5|fable-5[.-]1)/;
// models whose refusals the Claude API can hand to another model (server-side fallback)
const FALLBACK = /^claude-(opus-5-5|sonnet-5-5|fable-5-1)$/;
const ANSWER_NOTE = 'When you have the answer, call the final_result tool with it; do not answer in text.';
const REMIND = 'Call the final_result tool now with your answer.';

const DEFAULTS = {
  // a role is the model picked for it (wave 1 writes a whole sentence's graph: a strong model)
  roles: { haiku: { choice: 'haiku' }, generate: { choice: 'sol' }, reflect: { choice: 'sonnet' } },
  // rsi-batch/run_tests.sh: JEV_URL=https://openrouter.ai/api/v1/systemone JEV_MODEL=typesafe/jev-1.13
  jev: { via: 'openrouter', batch: 40 },
  // each maker's models: 'auto' | 'direct' | 'openrouter' (route)
  via: { anthropic: 'auto', openai: 'auto' },
  concurrency: 6,
};

export function settings() {
  const s = readJson(SETTINGS);
  const roles = {};
  for (const [r, dflt] of Object.entries(DEFAULTS.roles)) {
    const choice = s.roles?.[r]?.choice;
    roles[r] = MODEL_CHOICES.some((c) => c.id === choice) ? { choice } : dflt;
  }
  const via = JEV_VIA[s.jev?.via] ? s.jev.via : DEFAULTS.jev.via;
  const makers = Object.fromEntries(Object.keys(DEFAULTS.via).map((m) => [m, VIA.includes(s.via?.[m]) ? s.via[m] : 'auto']));
  return { roles, jev: { ...DEFAULTS.jev, via }, via: makers, concurrency: s.concurrency || DEFAULTS.concurrency };
}

export function saveSettings(next) {
  writeJson(SETTINGS, next);
}

export function keys() {
  return readJson(SECRETS).apiKeys || {};
}

export function saveKey(provider, key) {
  const s = readJson(SECRETS);
  s.apiKeys = { ...(s.apiKeys || {}), [provider]: key.trim() };
  writeJson(SECRETS, s);
}

// ------------------------------------------------------------------ HTTP

async function post(url, headers, body, signal, label) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new Error(`${label}: the request did not reach the server (${err.message}). `
      + 'A network block or the server refusing a browser request (CORS) looks like this.');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const e = new Error(`${label} ${res.status}: ${text.slice(0, 400)}`);
    e.status = res.status;
    throw e;
  }
  return res.json();
}

async function withRetry(fn, tries = 4) {
  for (let k = 0; ; k++) {
    try {
      return await fn();
    } catch (err) {
      const retry = err.status === 429 || err.status === 529 || (err.status >= 500 && err.status < 600);
      if (!retry || k >= tries - 1) throw err;
      await new Promise((r) => setTimeout(r, Math.min(2 ** k * 1000, 15000)));
    }
  }
}

// ------------------------------------------------------------------ LLM with tools

/**
 * One model call that may look things up first. `tools` are [{name, description,
 * parameters}] (JSON schema); `callTool(name, args)` runs one and returns text. The
 * answer comes back through a `final_result` tool whose input is `schema`, so it is
 * always an object, never prose to dig JSON out of.
 */
export async function llm({ role = 'reflect', system = '', instructions, input = '', tools = [], callTool,
  schema, maxTurns = 10, signal }) {
  const picked = currentChoice(settings().roles[role] ? role : 'haiku');
  const cfg = picked && route(picked.id);
  if (!cfg) {
    const how = settings().via[picked?.maker] || 'auto';
    const maker = picked?.maker === 'openai' ? 'an OpenAI' : 'an Anthropic';
    throw new Error(`No key reaches ${picked?.label || role}: add ${how === 'openrouter' ? 'an OpenRouter' : how === 'direct' ? maker : `${maker} or an OpenRouter`} key in Settings (⚙), or change how its models are reached there.`);
  }
  const final = { name: 'final_result', description: 'Return the final answer. Call this exactly once, at the end.',
    parameters: schema };
  const all = [...tools, final];
  const run = (c) => {
    const key = keys()[c.provider];
    if (c.provider === 'openai') return responsesLoop({ cfg: c, key, system, instructions, input, all, callTool, maxTurns, signal });
    if (c.provider === 'openrouter') {
      return openaiLoop({ cfg: c, key, url: 'https://openrouter.ai/api/v1/chat/completions', system, instructions, input, all, callTool, maxTurns, signal });
    }
    return anthropicLoop({ cfg: c, key, system, instructions, input, all, callTool, maxTurns, signal });
  };
  try {
    return await run(cfg);
  } catch (err) {
    // the maker's own API refused the key, the model or the request (400: a model that does not
    // take function tools on that endpoint), or the request never got there: the same model
    // through OpenRouter, when there is an OpenRouter key
    const viaOr = cfg.provider !== 'openrouter' && settings().via[picked.maker] === 'auto' && keys().openrouter && picked.openrouter
      && ([400, 401, 403, 404].includes(err?.status) || /did not reach the server/.test(err?.message || ''));
    if (!viaOr || err?.name === 'AbortError') throw err;
    if (/did not reach the server/.test(err?.message || '')) unreachable.add(cfg.provider);
    return run({ provider: 'openrouter', model: picked.openrouter });
  }
}

async function anthropicLoop({ cfg, key, system, instructions, input, all, callTool, maxTurns, signal }) {
  const content = [{ type: 'text', text: instructions, ...(instructions.length > 2000 ? { cache_control: { type: 'ephemeral' } } : {}) }];
  if (input) content.push({ type: 'text', text: input });
  const messages = [{ role: 'user', content }];
  const free = NO_FORCED_TOOL.test(cfg.model);
  const headers = {
    'content-type': 'application/json',
    'x-api-key': key,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  // a refusal on these models is answered by a fallback model the API picks by its category
  if (FALLBACK.test(cfg.model)) headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  let reminded = false;
  for (let turn = 0; turn < maxTurns; turn++) {
    const last = turn === maxTurns - 1;
    const body = {
      model: cfg.model, max_tokens: 16000, messages,
      tools: all.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
      tool_choice: free ? { type: 'auto' } : last ? { type: 'tool', name: 'final_result' } : { type: 'any' },
    };
    if (FALLBACK.test(cfg.model)) body.fallbacks = 'default';
    const sys = [system, free ? ANSWER_NOTE : ''].filter(Boolean).join('\n\n');
    if (sys) body.system = sys;
    const data = await withRetry(() => post('https://api.anthropic.com/v1/messages', headers, body, signal, 'Anthropic'));
    if (data.stop_reason === 'refusal') {
      throw new Error(`${cfg.model} declined this step${data.stop_details?.category ? ` (${data.stop_details.category})` : ''}.`);
    }
    messages.push({ role: 'assistant', content: data.content });
    const uses = (data.content || []).filter((c) => c.type === 'tool_use');
    const fin = uses.find((u) => u.name === 'final_result');
    if (fin) return fin.input;
    if (!uses.length) {
      // answered in text with tool_choice auto: ask once more for final_result
      if (free && !reminded && !last) {
        reminded = true;
        messages.push({ role: 'user', content: REMIND });
        continue;
      }
      throw new Error('The model answered without calling final_result.');
    }
    const results = [];
    for (const u of uses) {
      const out = callTool ? await callTool(u.name, u.input) : `no tool ${u.name}`;
      results.push({ type: 'tool_result', tool_use_id: u.id, content: String(out).slice(0, 20000) });
    }
    messages.push({ role: 'user', content: results });
  }
  throw new Error('No final answer after the tool turns.');
}

async function openaiLoop({ cfg, key, url, system, instructions, input, all, callTool, maxTurns, signal }) {
  const free = NO_FORCED_TOOL.test(cfg.model);
  const messages = [];
  const sys = [system, free ? ANSWER_NOTE : ''].filter(Boolean).join('\n\n');
  if (sys) messages.push({ role: 'system', content: sys });
  messages.push({ role: 'user', content: input ? `${instructions}\n\n${input}` : instructions });
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${key}` };
  let reminded = false;
  for (let turn = 0; turn < maxTurns; turn++) {
    const last = turn === maxTurns - 1;
    const body = {
      model: cfg.model, messages,
      tools: all.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
      tool_choice: free ? 'auto' : last ? { type: 'function', function: { name: 'final_result' } } : 'required',
    };
    const data = await withRetry(() => post(url, headers, body, signal, 'OpenRouter'));
    const choice = data.choices?.[0];
    const msg = choice?.message;
    if (!msg) throw new Error(`${cfg.model} returned no message.`);
    if (choice.finish_reason === 'content_filter' || msg.refusal) throw new Error(`${cfg.model} declined this step.`);
    messages.push(msg);
    const calls = msg.tool_calls || [];
    const fin = calls.find((c) => c.function?.name === 'final_result');
    if (fin) return JSON.parse(fin.function.arguments || '{}');
    if (!calls.length) {
      if (free && !reminded && !last) {
        reminded = true;
        messages.push({ role: 'user', content: REMIND });
        continue;
      }
      throw new Error('The model answered without calling final_result.');
    }
    for (const c of calls) {
      let args = {};
      try { args = JSON.parse(c.function.arguments || '{}'); } catch { /* keep {} */ }
      const out = callTool ? await callTool(c.function.name, args) : `no tool ${c.function.name}`;
      messages.push({ role: 'tool', tool_call_id: c.id, content: String(out).slice(0, 20000) });
    }
  }
  throw new Error('No final answer after the tool turns.');
}

/**
 * The same loop on OpenAI's own API, /v1/responses: function tools are flat ({type, name,
 * description, parameters}), a tool call is an output item {type: 'function_call', call_id, name,
 * arguments}, and its result goes back as {type: 'function_call_output', call_id, output} in the
 * next request, which continues the response before it (previous_response_id), so the model's
 * reasoning is kept between the turns.
 */
async function responsesLoop({ cfg, key, system, instructions, input, all, callTool, maxTurns, signal }) {
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${key}` };
  // strict: false: on this endpoint a function's schema is strict unless said otherwise, and a strict schema must
  // close every object (additionalProperties: false, every property required), which the skills' emit shapes
  // (list[dict], dict) do not; without it the request is refused before the model is asked
  const tools = all.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.parameters, strict: false }));
  let next = [{ role: 'user', content: input ? `${instructions}\n\n${input}` : instructions }];
  let previous = null;
  for (let turn = 0; turn < maxTurns; turn++) {
    const last = turn === maxTurns - 1;
    const body = { model: cfg.model, input: next, tools, tool_choice: last ? { type: 'function', name: 'final_result' } : 'required',
      ...(system ? { instructions: system } : {}), ...(previous ? { previous_response_id: previous } : {}) };
    const data = await withRetry(() => post('https://api.openai.com/v1/responses', headers, body, signal, 'OpenAI'));
    if (data.status === 'failed' || data.error) throw new Error(`OpenAI: ${data.error?.message || 'the response failed'}`);
    const items = data.output || [];
    if (items.some((x) => x.type === 'message' && (x.content || []).some((c) => c.type === 'refusal'))) throw new Error(`${cfg.model} declined this step.`);
    const calls = items.filter((x) => x.type === 'function_call');
    const fin = calls.find((c) => c.name === 'final_result');
    if (fin) return JSON.parse(fin.arguments || '{}');
    if (!calls.length) throw new Error('The model answered without calling final_result.');
    previous = data.id;
    next = [];
    for (const c of calls) {
      let args = {};
      try { args = JSON.parse(c.arguments || '{}'); } catch { /* keep {} */ }
      const out = callTool ? await callTool(c.name, args) : `no tool ${c.name}`;
      next.push({ type: 'function_call_output', call_id: c.call_id, output: String(out).slice(0, 20000) });
    }
  }
  throw new Error('No final answer after the tool turns.');
}

// ------------------------------------------------------------------ Jev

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
