/**
 * Which models there are, which one each role runs, and how a model is reached with the keys
 * this browser has. Keys and settings are kept in localStorage (infra/local.js KEYS).
 */

import { KEYS, readJson, writeJson } from '../../infra/local.js';

export const ROLES = {
  haiku: 'The agent steps: every kind: agent skill (its skill.md prompt)',
  generate: 'Stage 1 (umr_generate): writes a whole sentence\'s UMR at once',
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
  { id: 'sol62', label: 'GPT-6.2 Sol', maker: 'openai', openai: 'gpt-6.2-sol', openrouter: 'openai/gpt-6.2-sol' },
  { id: 'astra', label: 'GPT-6 Astra', maker: 'openai', openai: 'gpt-6-astra', openrouter: 'openai/gpt-6-astra' },
  { id: 'astra63', label: 'GPT-6.3 Astra', maker: 'openai', openai: 'gpt-6.3-astra', openrouter: 'openai/gpt-6.3-astra' },
];

/** Each role's model when none was picked: Haiku for the agent steps, Sol for wave 1, Sonnet for reflection. */
export const DEFAULT_CHOICE = { haiku: 'haiku', generate: 'sol', reflect: 'sonnet' };

// services a direct call could not reach in this visit (blocked network, refused browser request):
// later calls go through OpenRouter instead
export const unreachable = new Set();

/** How a maker's models may be reached: as the keys allow, its own API only, or OpenRouter only. */
export const VIA = ['auto', 'direct', 'openrouter'];

/**
 * How a model is reached with the keys there are (`k`, the saved keys by default): its maker
 * directly when that key is filled in, else OpenRouter; null when no key reaches it.
 */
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
  const s = readJson(KEYS.settings);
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
  writeJson(KEYS.settings, next);
}

export function keys() {
  return readJson(KEYS.secrets).apiKeys || {};
}

export function saveKey(provider, key) {
  const s = readJson(KEYS.secrets);
  s.apiKeys = { ...(s.apiKeys || {}), [provider]: key.trim() };
  writeJson(KEYS.secrets, s);
}
