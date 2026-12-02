/**
 * The tool loop in OpenAI's two shapes: chat completions (OpenRouter serves every model that
 * way) and OpenAI's own /v1/responses.
 */

import { ANSWER_NOTE, NO_FORCED_TOOL, REMIND, post, withRetry } from './http.js';

export async function openaiLoop({ cfg, key, url, system, instructions, input, all, callTool, maxTurns, signal }) {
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
export async function responsesLoop({ cfg, key, system, instructions, input, all, callTool, maxTurns, signal }) {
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
