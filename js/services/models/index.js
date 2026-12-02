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
 * Calls go from the browser straight to the provider.
 *
 *   settings.js   the models there are, which one a role runs, how it is reached, the keys
 *   anthropic.js  the tool loop on Anthropic's /v1/messages
 *   openai.js     the same loop on OpenRouter's chat completions and on OpenAI's /v1/responses
 *   jev.js        Jev's closed questions
 *   http.js       one request, retried when the server says try again
 */

import { currentChoice, keys, route, settings, unreachable } from './settings.js';
import { anthropicLoop } from './anthropic.js';
import { openaiLoop, responsesLoop } from './openai.js';

export * from './settings.js';
export { jev } from './jev.js';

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
