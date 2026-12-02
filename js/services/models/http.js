/**
 * One request to a model service, and what every tool loop shares: the answer always comes back
 * through a `final_result` tool, so it is an object and never prose to dig JSON out of.
 */

// models that refuse a forced tool call (tool_choice any / tool, OpenAI-style "required"): the
// answer is still asked for through final_result, with tool_choice auto and an instruction
export const NO_FORCED_TOOL = /(opus-5[.-]5|sonnet-5[.-]5|fable-5[.-]1)/;
export const ANSWER_NOTE = 'When you have the answer, call the final_result tool with it; do not answer in text.';
export const REMIND = 'Call the final_result tool now with your answer.';

export async function post(url, headers, body, signal, label) {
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

export async function withRetry(fn, tries = 4) {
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
