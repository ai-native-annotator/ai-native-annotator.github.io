/** The tool loop on Anthropic's own API (/v1/messages), called from the browser with the person's key. */

import { ANSWER_NOTE, NO_FORCED_TOOL, REMIND, post, withRetry } from './http.js';

// models whose refusals the Claude API can hand to another model (server-side fallback)
const FALLBACK = /^claude-(opus-5-5|sonnet-5-5|fable-5-1)$/;

export async function anthropicLoop({ cfg, key, system, instructions, input, all, callTool, maxTurns, signal }) {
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
