/**
 * Stand-ins for the models skillparse tests call (no key, no network to any provider):
 *
 *   systemone  OpenRouter's Jev endpoint: the first option ("predicate" when offered), "no"
 *   chat       OpenRouter chat completions: Haiku running a kind: agent skill (calls
 *              search_annotations, search_guidelines and propbank_lookup once each, those it has,
 *              then answers final_result with an emit that fits the schema), or the
 *              reflection (a one-edit proposal to the first skill file in the prompt)
 *   anthropic  the Anthropic Messages API, for Haiku through an Anthropic key
 *
 *   const { calls, anth, systemone, chat, anthropic } = require('./_skillparse-mocks.js')();
 *   await ctx.route('https://openrouter.ai/api/v1/systemone', systemone);
 */
module.exports = function mocks() {
  const calls = { jev: 0, questions: 0, haiku: 0, reflect: 0, tools: {}, systems: new Set(), heads: 0, skills: new Set(),
    jevStates: [], inputs: [], generated: [], delay: 0 };
  const wait = () => new Promise((r) => setTimeout(r, calls.delay));     // a slow model, when a test wants one

  /** Jev: the first option of every choice ("predicate" when it is one), "no" to every yes/no. */
  async function systemone(route) {
    const body = JSON.parse(route.request().postData());
    calls.jev++;
    calls.jevStates.push(body.state);
    await wait();
    const answers = {};
    for (const [k, q] of Object.entries(body.questions)) {
      calls.questions++;
      if (q.type === 'choice') {
        const opts = Object.keys(q.criteria);
        const pick = opts.includes('predicate') ? 'predicate' : opts[0];
        answers[k] = { type: 'choice', choice: pick, confidence: 0.9, probabilities: Object.fromEntries(opts.map((o) => [o, o === pick ? 0.9 : 0.1 / Math.max(1, opts.length - 1)])) };
      } else if (q.type === 'noul') {
        answers[k] = { type: 'noul', noul: 0.1 };
      } else {
        answers[k] = { type: 'score', score: 0, probabilities: { 0: 1 } };
      }
    }
    return route.fulfill({ json: { answers, model: body.model, usage: {} } });
  }

  /** An emit that fits the final_result schema; a skill that writes a graph writes one node. */
  /**
   * Wave 0's umr_generate: a one-node graph on the sentence's first token (an event, so that its
   * PropBank call is simulated), its alignment, and a document-level annotation that names the
   * sentence before it too.
   */
  function generated(input) {
    const n = Number((/Sentence number: (\d+)/.exec(input) || [])[1] || 1);
    const tok = (/\[1\](\S+)/.exec(input) || [])[1] || 'x';
    const v = `s${n}x`;
    const coref = n > 1 ? ` :coref ((s${n - 1}x :same-event ${v}))` : '';
    calls.generated.push({ n, before: /### Sentence \d+/.test(input) });
    return { graph: `(${v} / ${tok}-01 :aspect state)`, alignment: { [v]: [1, 1] },
      document: `(s${n}s0 / sentence :temporal ((document-creation-time :before ${v})) :modal ((root :modal author) (author :full-affirmative ${v}))${coref})` };
  }

  /**
   * user_panel local_change: changes for the comment "s1x 的 aspect 应该是 activity" (an attribute
   * changed, and a node added under s1x), read off the input's variables table.
   */
  function localChange(input) {
    calls.localChange = (calls.localChange || 0) + 1;
    calls.localInputs = [...(calls.localInputs || []), input];
    const top = /\| (s\d+x) \|/.exec(input)?.[1] || 's1x';
    return { changes: [
      { op: 'set_attribute', var: top, attribute: 'aspect', value: 'activity', reason: '评论说是 activity' },
      { op: 'add_node', var: 'n1', concept: '测试', span: null, parent: top, role: 'mod', reason: '测试新增' },
    ], summary: `${top} 的 aspect 改成 activity，加一个 mod。` };
  }

  /**
   * user_panel umr_generate_doc: every sentence listed under "The sentences to annotate", written
   * as wave 0's stand-in writes one; the coreference to the sentence before is put with the
   * EARLIER sentence on purpose, for the page to move it to the later one.
   */
  function generatedDoc(input) {
    const part = input.split('The sentences before them')[0].split('The sentences to annotate:')[1] || '';
    const sentences = [...part.matchAll(/### Sentence (\d+)[\s\S]*?\[1\](\S+)/g)].map((m) => ({ n: Number(m[1]), tok: m[2] }));
    calls.generatedDoc = [...(calls.generatedDoc || []), sentences.map((s) => s.n)];
    // the sentences it was given as already annotated, and whether each came with its graph and document blocks
    const before = input.split('The sentences before them')[1] || '';
    calls.generatedBefore = [...(calls.generatedBefore || []), [...before.matchAll(/### Sentence (\d+)\n\n[^\n]*\n\n```\n\(s\d+x[\s\S]*?```\n\n```\n\(s\d+s0 \/ sentence/g)].map((m) => Number(m[1]))];
    // a test can have one answer leave its last sentence out (calls.dropOnce), as a model sometimes does
    const kept = calls.dropOnce && sentences.length > 1 ? sentences.slice(0, -1) : sentences;
    calls.dropOnce = false;
    return { sentences: kept.map(({ n, tok }, k) => {
      const v = `s${n}x`;
      const next = sentences[k + 1];
      const coref = next ? ` :coref ((${v} :same-event s${next.n}x))` : '';
      return { index: n, graph: `(${v} / ${tok}-01 :aspect state)`, alignment: { [v]: [1, 1] },
        // the model says what it is least sure of in its second sentence
        doubts: n === 2 ? [{ var: v, note: '义项不确定：也可能是 02' }] : [],
        document: `(s${n}s0 / sentence :temporal ((document-creation-time :before ${v})) :modal ((root :modal author) (author :full-affirmative ${v}))${coref})` };
    }) };
  }

  /**
   * user_panel global_change (the expert mode's chat; it is given the whole document and the
   * sentence on screen). A comment with 全文: the top node of every sentence gets aspect activity.
   * Any other comment: the sentence on screen only, its aspect and a node added under its top.
   */
  function globalChange(input) {
    calls.globalChange = (calls.globalChange || 0) + 1;
    const numbers = [...input.split('### The sentence on screen')[0].matchAll(/### Sentence (\d+)/g)].map((m) => Number(m[1]));
    const here = Number(/### The sentence on screen\s+Sentence (\d+)/.exec(input)?.[1] || 0);
    calls.globalHere = [...(calls.globalHere || []), here];
    const said = input.split("### The person's comment")[1] || '';
    calls.globalSaid = [...(calls.globalSaid || []), said.trim()];
    calls.globalHistory = [...(calls.globalHistory || []), (/### The conversation so far\s+([\s\S]*?)### The person's comment/.exec(input)?.[1] || '').trim()];
    // a question is answered and changes nothing; "记一下" writes a note down
    if (/[?？]\s*$/.test(said.trim())) return { answer: '查过规范了：crater 不是命名实体类型。', changes: [], summary: '', notes: [] };
    if (/记一下/.test(said)) return { answer: '记下了。', changes: [], summary: '', notes: [{ sentence: here, about: `s${here}x`, note: '这个概念该不该是命名实体，待定' }] };
    if (!/全文/.test(said)) {
      return { answer: '', notes: [], changes: [
        { sentence: here, op: 'set_attribute', var: `s${here}x`, attribute: 'aspect', value: 'activity', reason: '评论说是 activity' },
        { sentence: here, op: 'add_node', var: 'n1', concept: '测试', span: null, parent: `s${here}x`, role: 'mod', reason: '测试新增' },
      ], summary: `s${here}x 的 aspect 改成 activity，加一个 mod。` };
    }
    return { answer: '', notes: [], changes: numbers.map((n) => ({ sentence: n, op: 'set_attribute', var: `s${n}x`, attribute: 'aspect', value: 'activity', reason: '全文统一' })),
      summary: `${numbers.length} 句的 aspect 都改成 activity。` };
  }

  /** user_panel compare_annotations (moderate mode): one remark, on what the list of differences names first. */
  function compared(input) {
    calls.compared = [...(calls.compared || []), input];
    const first = /\n1\. (\S+) — ([^:]*): A has (.*?); B has (.*)/.exec(input.split('### The differences found by comparing the triples')[1] || '');
    return { differences: first ? [{ about: first[2], a: first[3], b: first[4], prefer: 'A', why: '测试：A 符合规范。' }] : [],
      summary: first ? '两份标注有一处差别，建议从 A 开始。' : '两份标注一样。' };
  }

  /**
   * user_panel adjudicate (moderate mode): every numbered place of the stage is decided. Concepts
   * and attributes are decided as the second reading listed has them; document-level places as
   * the first reading listed (the one the version has); a place about a node says neither is right.
   */
  function adjudicated(input) {
    const stage = /stage: (\w+)\)/.exec(input)?.[1] || '';
    const places = [...(input.split('### The places to decide')[1] || '').matchAll(/\n(\d+)\. \[([\w-]+)\][^\n]*\n\s+- ([^:\n]+): [^\n]*\n\s+- ([^:\n]+):/g)];
    calls.adjudicated = [...(calls.adjudicated || []), { stage, n: places.length, input }];
    return { decisions: places.map((m) => ({ n: Number(m[1]), why: `测试：${stage}`,
      ...(stage === 'document' ? { choice: m[3].split(',')[0].trim() } : stage === 'nodes' ? { choice: 'neither', should_be: '另一个节点' } : { choice: m[4].split(',')[0].trim() }) })),
      summary: `${stage}: ${places.length}` };
  }

  /** user_panel adjudicate_review: the first round points out one place; a later round has nothing to add. */
  function reviewed(input) {
    calls.reviewed = [...(calls.reviewed || []), input];
    const first = /this is the first round/.test(input);
    const v = /\((s\d+\w+) \//.exec(input.split('### The adjudicated annotation')[1] || '')?.[1] || 's1x';
    return { points: first ? [{ about: v, issue: '测试：这里的 aspect 可能不对。', suggestion: 'state' }] : [], summary: first ? '有一处可能不对。' : '没有新的问题。' };
  }

  function emitFor(schema, input = '') {
    if (schema.properties?.decisions) return adjudicated(input);
    if (schema.properties?.points) return reviewed(input);
    if (schema.properties?.sentences) return generatedDoc(input);
    if (schema.properties?.differences) return compared(input);
    if (input.includes("### The person's comment") && /### Sentence \d+[\s\S]*Alignment:/.test(input)) return globalChange(input);
    if (input.includes("### The person's comment")) return localChange(input);
    if (schema.properties?.document && schema.properties?.graph?.type === 'string') return generated(input);
    const out = {};
    for (const [k, p] of Object.entries(schema.properties || {})) {
      out[k] = p.enum ? p.enum[0] : p.type === 'array' ? [] : p.type === 'object' ? {} : p.type === 'string' ? '' : 0;
    }
    if ('graph' in out) {
      out.graph = { nodes: [{ var: 'x', concept: 'test-01', span: [1, 1] }], edges: [], attrs: [] };
      if ('alignment' in out) out.alignment = [1, 1];
      // predicate writes one placeholder, which sent_type then takes (and the dispatcher stops
      // the second time round: same skill and input as an ancestor)
      if ('frame' in out) {
        out.graph.edges = [['x', 'ARG0', 'x1']];
        // the event's modal strength: an attribute of its node (web), not a field
        out.graph.attrs = [['x', 'modstr', 'full-affirmative']];
        out.open = [{ var: 'x1', text: 'placeholder', span: [2, 2] }];
      }
    }
    return out;
  }

  const reply = (route, name, args) => route.fulfill({ json: { choices: [{ message: { role: 'assistant', content: null,
    tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] } });

  async function chat(route) {
    const body = JSON.parse(route.request().postData());
    const sys = body.messages.find((m) => m.role === 'system')?.content || '';
    const user = body.messages.find((m) => m.role === 'user')?.content || '';
    if (sys.includes('maintain the skills')) {
      calls.reflect++;
      const m = /## (skills\/[^\n]*\.(?:md|py))\n```/.exec(user);
      return reply(route, 'final_result', { diagnosis: 'test diagnosis', layer: 'instructions',
        edits: [{ file: m ? m[1] : 'none', op: 'add', find: '', replace: '<!-- edit proposed by the test -->', why: 'test' }] });
    }
    calls.haiku++;
    calls.systems.add(sys);
    calls.bodies = [...(calls.bodies || []), { model: body.model, tool_choice: body.tool_choice, system: sys }];
    await wait();
    calls.inputs.push(body.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n'));
    if (user.startsWith('# Output Format')) calls.heads++;
    const skill = /## Input/.test(user) ? 'agent' : '?';
    calls.skills.add(skill);
    const names = body.tools.map((t) => t.function.name);
    const used = body.messages.some((m) => m.role === 'tool');
    if (used) {
      const res = body.messages.filter((m) => m.role === 'tool').map((m) => m.content).join('');
      // whole gold sentences, read in the page's Python from resources/gold/zh/gold.json
      if (res.includes('sentence level graph') && res.includes('have-org-role-91')) calls.tools.goldRead = true;
      if (res.includes('"examples"')) calls.tools.examplesRead = true;
      if (res.includes('# UMR guidelines on') && /Aspect/.test(res)) calls.tools.guidelinesRead = true;
      if (res.includes('# Gold annotations with') && res.includes('```')) calls.tools.goldMarkdown = true;
      if (res.includes('### 吃-01') && res.includes('Example 1:')) calls.tools.propbankRead = true;
      if (res.includes('# predicate (kind: agent)')) calls.tools.skillRead = true;
    }
    // the tools in turn, each once per step: gold annotations, the guidelines, then PropBank
    // (the merged Chinese file), as a predicate would
    const asked = body.messages.flatMap((m) => m.tool_calls || []).map((c) => c.function.name);
    const plan = [['call_skill', { skill: 'predicate' }], ['search_annotations', { language: 'zh', keywords: ['have-org-role-91', '报导'] }],
      ['search_guidelines', { keywords: ['aspect', 'habitual'] }],
      ['propbank_lookup', { lemmas: ['吃'], language: 'zh' }]];
    for (const [name, args] of plan) {
      if (names.includes(name) && !asked.includes(name)) {
        calls.tools[name] = (calls.tools[name] || 0) + 1;
        return reply(route, name, args);
      }
    }
    return reply(route, 'final_result', emitFor(body.tools.find((t) => t.function.name === 'final_result').function.parameters,
      body.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')));
  }

  /** Haiku through the Anthropic API (the Messages API's tool_use blocks). */
  const anth = { calls: 0, models: new Set(), bodies: [] };
  async function anthropic(route) {
    const body = JSON.parse(route.request().postData());
    anth.calls++;
    anth.models.add(body.model);
    anth.bodies = [...anth.bodies, { model: body.model, tool_choice: body.tool_choice, fallbacks: body.fallbacks,
      system: body.system || '', beta: route.request().headers()["anthropic-beta"] || "" }];
    await wait();
    const names = body.tools.map((x) => x.name);
    const used = body.messages.some((m) => Array.isArray(m.content) && m.content.some((c) => c.type === 'tool_result'));
    const use = (name, input) => route.fulfill({ json: { content: [{ type: 'tool_use', id: `t${Math.random()}`, name, input }], stop_reason: 'tool_use' } });
    if (!used && names.includes('search_guidelines')) return use('search_guidelines', { keywords: ['aspect'] });
    return use('final_result', emitFor(body.tools.find((x) => x.name === 'final_result').input_schema));
  }

  /** OpenAI's own API, /v1/responses: one lookup when the skill has search_guidelines, then final_result. */
  const oa = { bodies: [] };
  async function openaiResponses(route) {
    const body = JSON.parse(route.request().postData());
    oa.bodies.push({ url: route.request().url(), model: body.model, tool_choice: body.tool_choice, previous: body.previous_response_id || '',
      tools: body.tools.map((x) => `${x.type}:${x.name}`), input: body.input });
    const call = (name, args) => route.fulfill({ json: { id: `resp_${oa.bodies.length}`, status: 'completed',
      output: [{ type: 'reasoning', id: 'rs_1', summary: [] }, { type: 'function_call', call_id: `call_${oa.bodies.length}`, name, arguments: JSON.stringify(args) }] } });
    if (!body.previous_response_id && body.tools.some((x) => x.name === 'search_guidelines')) return call('search_guidelines', { keywords: ['aspect'] });
    return call('final_result', emitFor(body.tools.find((x) => x.name === 'final_result').parameters));
  }

  return { calls, anth, oa, systemone, chat, anthropic, openaiResponses };
};
