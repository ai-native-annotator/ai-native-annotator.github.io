/**
 * index.html, the expert and apprentice modes (js/state/modes.js, js/modes/). They are views of the same
 * steps as the manual mode, which the other two scripts cover.
 *
 * Expert:
 *   1. One button generates the whole document in one answer (nothing before it);
 *      a document-level relation the model wrote with the earlier sentence is with the later one.
 *   2. A sentence shows its graph, its UMR text and its document-level relations in words
 *      (「玳」 句1 … 「它」), not variables; a relation's label can be changed, a relation deleted, one added.
 *   3. The chat changes this sentence: the proposal is drawn in color, Enter applies it.
 *   4. The chat changes the whole document: every change says its sentence, a click goes there and
 *      shows that sentence's changes; applying changes every sentence.
 *   5. A sentence can be generated again; Enter goes to the next sentence and counts it as checked.
 *   6. No step id is on screen, and the manual mode still has every step.
 * Apprentice:
 *   7. Nothing is generated: the graph (drawing or UMR text) on one side; on the other how the
 *      sentence is cut piece by piece, and one step with what it decides and its answer; Enter
 *      confirms and runs the next; any step, of a finished sentence too, can be opened, corrected
 *      by hand or run again with a hint.
 *   8. When a sentence's steps are done the next sentence is offered, then the document wave.
 *
 * Models are stand-ins (_skillparse-mocks.js); Pyodide comes from the CDN.
 * Run: npm run test:browser -- modes-test.js
 */
const { launchBrowser } = require('./_browser');
const BASE = process.env.BASE || 'http://localhost:8899';

let pass = 0, fail = 0;
const check = (label, ok, extra = '') => {
  (ok ? pass++ : fail++);
  console.log(`  ${ok ? '✓' : '✖'} ${label}${extra ? '\n      ' + extra : ''}`);
};

(async () => {
  const { calls, systemone, chat } = require('./_skillparse-mocks.js')();
  const proxy = process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`, '--proxy-bypass-list=localhost;127.0.0.1'] : [];
  const browser = await launchBrowser({ args: proxy });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true, locale: 'zh-CN' });
  await ctx.route('https://openrouter.ai/api/v1/systemone', systemone);
  await ctx.route('https://openrouter.ai/api/v1/chat/completions', chat);
  await ctx.addInitScript(() => {
    localStorage.setItem('annotator_secrets', JSON.stringify({ apiKeys: { openrouter: 'test-key' } }));
    localStorage.setItem('skillparse_lang', 'zh');
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const settled = async () => {
    await page.waitForTimeout(150);
    await page.waitForFunction(() => (document.body.dataset.running || '0') === '0', null, { timeout: 180000 });
    await page.waitForTimeout(400);
  };
  const importDoc = async (name, text) => {
    await page.click('#btn-import');
    await page.fill('#modal textarea', text);
    await page.fill('#modal input[type=text]', name);
    await page.check('#modal input[value="txt-lines"]');
    await page.click('#modal button:text-is("导入")');
    await page.waitForFunction((n) => document.getElementById('doc').value === n
      && /就绪/.test(document.getElementById('status').textContent), name, { timeout: 60000 });
  };
  const mode = async (m) => { await page.click(`#mode-switch button[data-mode="${m}"]`); await settled(); };

  await page.goto(`${BASE}/index.html`);
  await page.waitForFunction(() => /就绪/.test(document.getElementById('status').textContent), null, { timeout: 180000 });
  check('the page opens in the manual mode: four panes, no focus view',
    await page.evaluate(() => document.body.dataset.mode === 'manual' && getComputedStyle(document.getElementById('focus')).display === 'none'
      && getComputedStyle(document.getElementById('pane-work')).display !== 'none'));

  // ---- expert
  await importDoc('ex', '玳瑁是海龟。\n它们吃海绵。\n海绵很多。');
  await mode('expert');
  await page.waitForSelector('.fx-start .fx-generate');
  check('expert mode waits with one button: nothing is generated before it is clicked', !calls.generatedDoc && !calls.generated.length);
  await page.click('.fx-start .fx-generate');
  const banner = await page.waitForSelector('.fx-banner .fx-bar', { timeout: 10000 }).then(() => page.textContent('.fx-banner-text')).catch(() => '');
  check('while it is written: which sentences, how many are done, the time so far and about how long is left, with a bar',
    /第 1–3 句/.test(banner) && /已完成 0\/3 句/.test(banner) && /已用 0:0\d/.test(banner) && /大约还要/.test(banner), banner);
  await page.waitForFunction(() => document.querySelectorAll('.fx-sentences li.made').length === 3, null, { timeout: 120000 });
  await settled();
  check('the button generates the whole document, several sentences in one answer',
    JSON.stringify(calls.generatedDoc) === '[[1,2,3]]' && !calls.generated.length, JSON.stringify(calls.generatedDoc));
  check('the panes are gone, the sentence is in the middle and the chat on the right',
    await page.evaluate(() => getComputedStyle(document.getElementById('pane-work')).display === 'none'
      && !!document.querySelector('.fx-main .graph-panel') && !!document.querySelector('.fx-chat textarea')));

  await page.click('.fx-sentences li >> nth=1');
  await page.waitForFunction(() => /第 2 句/.test(document.querySelector('.fx-title')?.textContent || ''));
  await page.waitForSelector('.fx-rel');
  const flags = await page.$$eval('.fx-flag', (e) => e.map((x) => x.textContent));
  check('the places to look at first are listed: what the model said it doubted, and what the checks found (a sense PropBank lacks)',
    flags.some((f) => /模型不确定「它」义项不确定：也可能是 02/.test(f)) && flags.some((f) => /PropBank 里没有这个义项/.test(f)), flags.join(' | '));
  check('and the list of sentences counts them', /⚠\d/.test(await page.textContent('.fx-sentences li >> nth=1')), await page.textContent('.fx-sentences li >> nth=1'));
  const umrText = await page.textContent('.fx-umr pre');
  check("the UMR text is the sentence's graph and then its modal annotation as the file writes it (temporal and coreference are with the whole document); the drawing is folded",
    /\(s2x \/ 它-01[\s\S]*\(s2s0 \/ sentence {4}:modal \(\(root :modal author\)\s+\(author :full-affirmative s2x\)\)\)$/.test(umrText) && !/:coref|:temporal/.test(umrText)
      && await page.evaluate(() => document.querySelector('.fx-umr').open && !document.querySelector('.fx-graph').open), umrText);
  const here = await page.evaluate(() => ({
    groups: [...new Set([...document.querySelectorAll('.fx-main .fx-rel')].map((x) => x.dataset.group))].join(),
    ends: [...document.querySelectorAll('.fx-main .fx-rel')].map((e) => [...e.querySelectorAll('.fx-end')].map((x) => x.textContent).join(' → ')).join(' | '),
    note: document.querySelector('.fx-modal-note')?.textContent || '' }));
  check('below it only the modal relations of the sentence, each end its variable and its concept; a note says where the others are',
    here.groups === 'modal' && /s2x \/ 它-01/.test(here.ends) && /整篇/.test(here.note), JSON.stringify(here));
  const exported = async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.fx-export')]);
    return require('fs').readFileSync(await dl.path(), 'utf8');
  };
  await page.click('.fx-rel-add summary');
  await page.waitForSelector('.fx-rel-form select');
  const form = page.locator('.fx-rel-form select');
  check('a relation added here is a modal one', (await form.nth(0).locator('option').allTextContents()).join() === '情态');
  await form.nth(1).selectOption('null-conceiver');
  await form.nth(2).selectOption('full-negative');
  await form.nth(3).selectOption('s2x');
  await page.click('.fx-rel-form button');
  await settled();
  check('a modal relation can be added between two ends picked by their words', /\(null-conceiver :full-negative s2x\)/.test(await exported()));
  await page.waitForSelector('.fx-rel');
  check('and the UMR text has it', /\(null-conceiver :full-negative s2x\)/.test(await page.textContent('.fx-umr pre')));
  await page.evaluate(() => [...document.querySelectorAll('.fx-main .fx-rel')].find((e) => e.querySelector('select.fx-rel-label')?.value === 'full-negative').querySelector('.fx-rel-del').click());
  await settled();
  check('and deleted', !/\(null-conceiver :full-negative s2x\)/.test(await exported()));
  // the temporal and coreference relations are with the whole document: the note goes there
  await page.click('.fx-to-whole');
  await page.waitForSelector('.fx-doc-rels .fx-rel[data-a="s1x"][data-b="s2x"]');
  await page.locator('.fx-doc-rels .fx-rel[data-a="s1x"][data-b="s2x"] select.fx-rel-label').selectOption('subset-of');
  await settled();
  check("the note goes to the whole document, where a coreference relation's label is changed, and the file has it", /\(s1x :subset-of s2x\)/.test(await exported()));
  await page.click('.fx-sentences li >> nth=1');
  await page.waitForFunction(() => /第 2 句/.test(document.querySelector('.fx-title')?.textContent || ''));
  await page.waitForSelector('.fx-rel');
  let umr = await page.textContent('.fx-umr pre');

  // the chat: this sentence
  await page.waitForSelector('.fx-main .fx-umr pre');
  await page.fill('.fx-say', 's2x 的 aspect 应该是 activity');
  await page.press('.fx-say', 'Enter');
  await page.waitForSelector('.fx-apply', { timeout: 60000 });
  await page.waitForSelector('.fx-main .penman-preview .mk-add, .fx-main .penman-preview .mk-chg', { timeout: 20000 });
  check('the chat, told nothing about the whole document, proposes changes of the sentence on screen, drawn in color on its text',
    (await page.$$eval('.fx-turn.ai .change-item', (e) => e.length)) === 2 && calls.globalChange === 1 && calls.globalHere[0] === 2 && !calls.localChange,
    JSON.stringify(calls.globalHere));
  await page.locator('.fx-title').click();            // away from the chat box
  await page.keyboard.press('Enter');
  await settled();
  await page.waitForSelector('.fx-closed');
  umr = await page.textContent('.fx-umr pre');
  check('Enter applies the proposal', /:aspect activity/.test(umr) && /测试/.test(umr) && /已应用 2\/2/.test(await page.textContent('.fx-closed')), umr);

  // a concept and a relation's label are changed on the drawing itself
  await page.click('.fx-graph > summary');
  await page.waitForSelector('.fx-graph .graph-svg .g-role.editable');
  await page.click('.fx-graph .graph-svg .g-role.editable');
  await page.fill('.fx-pop-input', 'ARG1');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  await page.waitForSelector('.fx-umr pre');
  check("a relation's label is changed where it is drawn, and the UMR follows", /:ARG1 \(s2x2 \/ 测试\)/.test(await page.textContent('.fx-umr pre')), await page.textContent('.fx-umr pre'));
  await page.waitForSelector('.fx-graph .graph-svg [data-var="s2x2"] .g-concept.editable');
  await page.click('.fx-graph .graph-svg [data-var="s2x2"] .g-concept.editable');
  await page.fill('.fx-pop-input', '海绵');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  await page.waitForSelector('.fx-umr pre');
  check('a concept too, and the file has both', /:ARG1 \(s2x2 \/ 海绵\)/.test(await exported()), await page.textContent('.fx-umr pre'));
  await page.waitForSelector('.fx-graph .graph-svg [data-var="s2x"] .g-attr.editable');
  await page.click('.fx-graph .graph-svg [data-var="s2x"] .g-attr.editable');
  check('an attribute is changed there too: its value is in the box', (await page.inputValue('.fx-pop-input')) === 'activity');
  await page.fill('.fx-pop-input', 'state');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  await page.waitForSelector('.fx-umr pre');
  check('and the UMR has the new value', /\(s2x \/ 它-01\s+:aspect state/.test(await page.textContent('.fx-umr pre')), await page.textContent('.fx-umr pre'));
  await page.waitForSelector('.fx-graph .graph-svg [data-var="s2x"] .g-attr.editable');
  await page.click('.fx-graph .graph-svg [data-var="s2x"] .g-attr.editable');
  await page.fill('.fx-pop-input', '');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  await page.waitForSelector('.fx-umr pre');
  check('an attribute left empty goes', !/:aspect/.test((await page.textContent('.fx-umr pre')).split('(s2s0')[0]), await page.textContent('.fx-umr pre'));
  // the words a node stands for: several tokens, one node
  await page.waitForSelector('.fx-graph .graph-svg [data-var="s2x2"] .g-var.editable');
  await page.click('.fx-graph .graph-svg [data-var="s2x2"] .g-var.editable');
  await page.fill('.fx-pop-input', '4-5');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  check('the words a node is aligned to are changed there: one node for several tokens', /^s2x2: 4-5$/m.test(await exported()));
  await page.waitForSelector('.fx-graph .graph-svg [data-var="s2x2"] .g-var.editable');
  await page.click('.fx-graph .graph-svg [data-var="s2x2"] .g-var.editable');
  await page.fill('.fx-pop-input', '4-99');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  const refused = await page.textContent('#toast');
  check('a span outside the sentence is refused, and nothing changes', /not in the sentence/.test(refused) && /^s2x2: 4-5$/m.test(await exported()), refused);
  check('the drawing stays open after a change', await page.evaluate(() => document.querySelector('.fx-graph').open));

  // the same where the UMR is written: a concept (its box says what it is aligned to, and only the
  // concept changes), a relation's label; the steps and the file follow
  const concept = '.fx-umr pre .fx-concept[data-var="s2x2"]';
  await page.hover(concept);
  check('pointing at a concept of the UMR text marks its words in the sentence',
    (await page.$$eval('.fx-sentence .fx-tok.on', (e) => e.map((x) => x.textContent).join(''))) === '海绵');
  await page.click(concept);
  const where = await page.textContent('.fx-pop .fx-pop-note');
  check('clicking it opens a box that says which tokens it is aligned to and which words they are, with the concept to change',
    /s2x2/.test(where) && /4-5/.test(where) && /海绵/.test(where) && /不改对齐/.test(where)
      && (await page.inputValue('.fx-pop-input')) === '海绵', where);
  check('its words stay marked in the sentence while the box is open',
    (await page.$$eval('.fx-sentence .fx-tok.on', (e) => e.map((x) => x.dataset.k).join())) === '4,5');
  await page.fill('.fx-pop-input', '海洋');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  await page.waitForSelector(concept);
  let changed = await exported();
  check('the concept is changed and the alignment is not', /:ARG1 \(s2x2 \/ 海洋\)/.test(changed) && /^s2x2: 4-5$/m.test(changed), changed);
  check('the step underneath has the new concept, and the alignment is its own now (not worked out from the concept)', await page.evaluate(async () => {
    const { py } = await import('./js/infra/py.js');
    const made = (await py('graph', { i: 1 })).nodes.find((n) => n.var === 's2x2');
    const step = await py('node', { w: 'sentence', i: 1, nid: made.node });
    return step.output.graph.nodes.some((n) => n.concept === '海洋') && made.auto === false;
  }));
  await page.locator('.fx-title').hover();
  check('the box is gone and nothing stays marked', (await page.$('.fx-pop')) === null && (await page.$$('.fx-sentence .fx-tok.on')).length === 0);
  const label = '.fx-umr pre .fx-role:not(.fx-attr)';
  await page.click(label);
  check("a relation's label clicked in the UMR text is in the box", (await page.inputValue('.fx-pop-input')) === 'ARG1');
  await page.fill('.fx-pop-input', 'ARG2');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  await page.waitForSelector(label);
  changed = await exported();
  check('and is changed in the file', /:ARG2 \(s2x2 \/ 海洋\)/.test(changed), changed);
  // back to what the checks below expect
  await page.click(label);
  await page.fill('.fx-pop-input', 'ARG1');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  await page.waitForSelector(concept);
  await page.click(concept);
  await page.fill('.fx-pop-input', '海绵');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  check('changed back the same way', /:ARG1 \(s2x2 \/ 海绵\)/.test(await exported()));

  // the same chat, about the whole document
  await page.fill('.fx-say', '全文的 aspect 都改成 activity');
  await page.press('.fx-say', 'Enter');
  await page.waitForSelector('.fx-apply', { timeout: 60000 });
  const tags = await page.$$eval('.fx-turn.ai:last-child .fx-jump', (e) => e.map((x) => x.textContent));
  check('a change of the whole document, asked in the same chat, names the sentence of each change', calls.globalChange === 2 && tags.join() === '句1,句2,句3', tags.join());
  await page.locator('.fx-turn.ai:last-child .fx-jump').nth(2).click();
  await page.waitForFunction(() => /第 3 句/.test(document.querySelector('.fx-title')?.textContent || ''));
  await page.waitForSelector('.fx-main .penman-preview .mk-add, .fx-main .penman-preview .mk-chg', { timeout: 20000 });
  check("a click on a change goes to its sentence and shows that sentence's changes", true);
  await page.click('.fx-apply');
  await settled();
  const file = await exported();
  check('applying changes every sentence', (file.match(/:aspect activity/g) || []).length === 3 && /已应用 3\/3/.test(await page.textContent('.fx-turn.ai:last-child .fx-closed')));

  // the assistant also answers and notes: a question changes nothing, and is read with what was said before
  await page.fill('.fx-say', 'crater 是命名实体类型吗？');
  await page.press('.fx-say', 'Enter');
  await page.waitForSelector('.fx-turn.ai:last-child .fx-answer', { timeout: 60000 });
  check('a question is answered in the same chat, with the conversation so far, and proposes nothing',
    /不是命名实体类型/.test(await page.textContent('.fx-turn.ai:last-child .fx-answer')) && !(await page.$('.fx-turn.ai:last-child .fx-apply'))
      && /Person \(looking at sentence \d+\): 全文的 aspect/.test(calls.globalHistory[calls.globalHistory.length - 1]), calls.globalHistory[calls.globalHistory.length - 1]);
  await page.fill('.fx-say', '这个疑问记一下');
  await page.press('.fx-say', 'Enter');
  await page.waitForFunction(() => /（1）|\(1\)/.test(document.querySelector('.fx-notes summary')?.textContent || ''), null, { timeout: 60000 });
  check('a question the assistant notes is kept in the list of questions', true);
  // a part of the sentence selected: a box to comment on it, which goes to the same assistant
  await page.evaluate(() => {
    const toks = document.querySelectorAll('.fx-top .fx-sentence .fx-tok');
    const r = document.createRange();
    r.setStartBefore(toks[0]);
    r.setEndAfter(toks[1]);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    toks[1].dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 300, clientY: 200 }));
  });
  await page.waitForSelector('.fx-comment .fx-comment-text', { timeout: 10000 });
  await page.fill('.fx-comment-text', '这里只记下来');
  await page.click('.fx-comment-note');
  await page.waitForFunction(() => /（2）|\(2\)/.test(document.querySelector('.fx-notes summary')?.textContent || ''), null, { timeout: 10000 });
  await page.evaluate(() => {
    const toks = document.querySelectorAll('.fx-top .fx-sentence .fx-tok');
    const r = document.createRange();
    r.setStartBefore(toks[0]);
    r.setEndAfter(toks[1]);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    toks[1].dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 300, clientY: 200 }));
  });
  await page.waitForSelector('.fx-comment .fx-comment-text', { timeout: 10000 });
  await page.fill('.fx-comment-text', '这是命名实体吗？');
  await page.press('.fx-comment-text', 'Enter');
  await page.waitForFunction(() => document.querySelectorAll('.fx-turn.ai .fx-answer').length >= 3, null, { timeout: 60000 });
  check('a comment on a selected part goes to the assistant with the part selected; one can also only be noted',
    /^Selected in sentence 3 \(text, tokens 1-2\): /.test(calls.globalSaid[calls.globalSaid.length - 1]) && !!(await page.$('.fx-turn.me:last-of-type .fx-quote, .fx-turn.me .fx-quote')), calls.globalSaid[calls.globalSaid.length - 1]);
  // a variable clicked: every place the node is written is marked
  await page.click('.fx-main .fx-umr .fx-var');
  check('a click on a variable marks every place its node is written', (await page.$$eval('.fx-main .same', (e) => e.length)) >= 1 && !!(await page.$('.fx-top .fx-sentence')));
  await page.click('.fx-main .fx-umr .fx-var');

  // again, and on
  const before = (calls.generated || []).length;
  await page.waitForSelector('.fx-regen:not([disabled])');
  await page.click('.fx-regen');
  await settled();
  check('one sentence can be generated again (wave 1 for that sentence)', calls.generated.length === before + 1 && calls.generated[calls.generated.length - 1].n === 3);
  const again = calls.inputs[calls.inputs.length - 1].split('The sentences before it')[1] || '';
  check('it is given every sentence before it as it is now, corrections included, each graph and annotation in a block',
    /### Sentence 1[\s\S]*```\n\(s1x[\s\S]*:aspect activity[\s\S]*```[\s\S]*### Sentence 2[\s\S]*:ARG1 \(s2x2 \/ 海绵\)[\s\S]*\(s2s0 \/ sentence/.test(again), again.slice(0, 300));
  await page.click('.fx-sentences li >> nth=0');
  await page.waitForFunction(() => /第 1 句/.test(document.querySelector('.fx-title')?.textContent || ''));
  await page.waitForSelector('.fx-next:not([disabled])');
  await page.locator('.fx-title').click();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /第 2 句/.test(document.querySelector('.fx-title')?.textContent || ''));
  check('Enter goes to the next sentence and counts the one left as checked',
    /已看 1 \/ 3/.test(await page.textContent('.fx-progress')) && (await page.$$eval('.fx-sentences li.seen', (e) => e.length)) === 1);
  await page.locator('.fx-tools summary').first().click();
  await page.waitForSelector('.fx-tools-list details, .fx-tools-list .note');
  const closed = await page.$$eval('.fx-tools-list details', (e) => e.length && e.every((x) => !x.open));
  check('the tool calls are listed closed', closed, await page.textContent('.fx-tools'));
  check('no step id is on screen', !/\b0\.\d|0B\b/.test(await page.evaluate(() => document.querySelector('.fx-main').innerText)));
  await mode('manual');
  await page.click('.wave-tab:has-text("sentence")');
  await page.waitForTimeout(400);
  check('the manual mode has every step of what the expert mode made',
    (await page.$$eval('.tree li', (e) => e.length)) >= 2 && await page.evaluate(() => getComputedStyle(document.getElementById('focus')).display === 'none'));

  // a longer document is asked for in one answer too; the rest of an answer that stops short is asked for next
  await importDoc('long', '一。\n二。\n三。\n四。\n五。\n六。\n七。\n八。\n九。\n十。\n十一。\n十二。\n十三。\n十四。');
  await mode('expert');
  await page.waitForSelector('.fx-start .fx-generate');
  const docsBefore = calls.generatedDoc.length;
  calls.dropOnce = true;                 // the first answer leaves its last sentence out
  await page.click('.fx-start .fx-generate');
  await page.waitForFunction(() => document.querySelectorAll('.fx-sentences li.made').length === 14, null, { timeout: 180000 });
  await settled();
  const chunks = calls.generatedDoc.slice(docsBefore).map((c) => `${c[0]}-${c[c.length - 1]}`).join(' ');
  const given = calls.generatedBefore.slice(docsBefore).map((b) => b.length).join(' ');
  check('a longer document is asked for whole, in one answer; what an answer leaves out is asked for next, given every sentence written by then',
    chunks === '1-14 14-14' && given === '0 13', `${chunks} | given ${given}`);
  check('so a sentence an answer left out does not stop the generation', /生成了 14 句/.test(await page.textContent('#status')), await page.textContent('#status'));
  // two nodes that are one concept are merged: one node, the words of both, the edges of both
  const merged = await page.evaluate(async () => {
    const { py } = await import('./js/infra/py.js');
    await py('apply_changes', { i: 4, name: 'global_change', changes: [{ op: 'add_node', var: 'n1', concept: '乙', span: [2, 2], parent: 's5x', role: 'mod' }] });
    const r = await py('apply_changes', { i: 4, name: 'global_change', changes: [{ op: 'merge_nodes', var: 's5x2', into: 's5x', concept: '五-乙' }] });
    const g = await py('graph', { i: 4 });
    return { ok: r.applied.every((a) => a.ok), nodes: g.nodes.map((n) => `${n.var}/${n.concept}/${n.align}`) };
  });
  check('merge_nodes makes two nodes one, with the new concept and the words of both', merged.ok && merged.nodes.join() === 's5x/五-乙/1-2', JSON.stringify(merged));
  // a step of an earlier sentence that is not finished does not stop a later sentence's document level
  await page.evaluate(async () => {
    const { py } = await import('./js/infra/py.js');
    // sentence 1 gets a second node, whose step is then undone: the sentence waits for it
    await py('apply_changes', { i: 0, name: 'global_change', changes: [{ op: 'add_node', var: 'n1', concept: '甲', span: null, parent: 's1x', role: 'mod' }] });
    const ep = await py('episode', { w: 'sentence', i: 0 });
    await py('reset', { w: 'sentence', i: 0, nid: ep.nodes[ep.nodes.length - 1].id });
    if (!(await py('items', { w: 'sentence' }))[0].status.startsWith('pending')) throw new Error('sentence 1 should have a step to do');
  });
  // the chat is given the document-level annotation too, and its changes may be of it: a relation
  // between nodes of two sentences is added (kept with the later sentence), relabelled, removed
  const across = await page.evaluate(async () => {
    const { py } = await import('./js/infra/py.js');
    const doc = async (i) => (await py('graph', { i })).document;
    const given = (await py('panel_start', { name: 'global_change', i: 0, comment: 'x' })).input;
    const add = await py('apply_changes', { i: 0, name: 'global_change', changes: [
      { sentence: 1, op: 'add_doc_relation', group: 'temporal', source: 's1x', relation: 'depends-on', target: 's4x' },
      { sentence: 1, op: 'add_doc_relation', group: 'coref', source: 's1zz', relation: 'same-entity', target: 's4x' }] });
    const added = await doc(3);
    await py('apply_changes', { i: 3, name: 'global_change', changes: [{ op: 'set_doc_relation', source: 's1x', target: 's4x', relation: 'before' }] });
    const set = await doc(3);
    await py('apply_changes', { i: 3, name: 'global_change', changes: [{ op: 'delete_doc_relation', source: 's1x', target: 's4x' }] });
    const pv = await py('preview_changes', { i: 3, name: 'global_change', changes: [
      { op: 'add_doc_relation', group: 'temporal', source: 's2x', relation: 'after', target: 's4x' },
      { op: 'delete_doc_relation', source: 'document-creation-time', target: 's4x' }] });
    const marks = (pv.doc_lines || []).flat().filter((x) => x.m).map((x) => `${x.m}:${x.t}`);
    return { given: /Document level:[\s\S]*:temporal/.test(given), add: add.applied, added, set, gone: await doc(3), marks,
      text: (pv.doc_lines || []).map((l) => l.map((x) => x.t).join('')).join('\n') };
  });
  check('a change proposed in the chat may be of the document-level relations, across sentences: added to the later sentence, relabelled, removed; a node that does not exist is refused',
    across.given && across.add[0].ok && across.add[0].sentence === 4 && !across.add[1].ok && /s1zz/.test(across.add[1].why)
      && /\(s1x :depends-on s4x\)/.test(across.added) && /\(s1x :before s4x\)/.test(across.set) && !/s1x :\S+ s4x/.test(across.gone), JSON.stringify(across).slice(0, 500));
  check('and its preview is the sentence\'s document-level annotation with the relation added and the one removed marked',
    across.marks.includes('add:(s2x :after s4x)') && across.marks.includes('del:(document-creation-time :before s4x)') && /^\(s4s0 \/ sentence\n {4}:temporal \(/.test(across.text) && /\)\)$/.test(across.text),
    `${across.marks.join(' | ')}\n${across.text}`);
  // a proposal's change of a temporal relation is not hidden in the sentence, which otherwise shows only the modal ones
  const mixed = await page.evaluate(async () => {
    const { documentLines } = await import('./js/components/relations.js');
    const { py } = await import('./js/infra/py.js');
    const g = await py('graph', { i: 3 });
    const pv = await py('preview_changes', { i: 3, name: 'global_change', changes: [{ op: 'add_doc_relation', group: 'temporal', source: 's2x', relation: 'after', target: 's4x' }] });
    const text = (ls) => ls.map((l) => l.map((x) => (x.m ? `[${x.m}]${x.t}` : x.t)).join('')).join('\n');
    return { plain: text(documentLines(g, ['modal'])), marked: text(documentLines(g, ['modal'], pv.doc_lines)) };
  });
  check("the sentence's own text keeps the modal relations, and with a proposal also the relation it changes",
    /^\(s4s0 \/ sentence\n {4}:modal \(/.test(mixed.plain) && !/temporal/.test(mixed.plain) && /\)\)$/.test(mixed.plain)
      && /\n {4}:temporal \(\[add\]\(s2x :after s4x\)\)\n {4}:modal \(/.test(mixed.marked) && !/document-creation-time/.test(mixed.marked) && /\)\)$/.test(mixed.marked), `${mixed.plain}\n--\n${mixed.marked}`);
  await page.click('.fx-whole');
  await page.waitForSelector('.fx-doc-rels .fx-rel-add > summary');
  await page.locator('.fx-doc-rels .fx-rel-add > summary').click();
  await page.waitForSelector('.fx-end-pick.active');
  await page.locator('.fx-article .fx-sentence[data-s="1"] .fx-tok').first().click();
  await page.locator('.fx-article .fx-sentence[data-s="2"] .fx-tok').first().click();
  await page.locator('.fx-doc-rels .fx-rel-form > select').nth(0).selectOption('coref');
  await page.locator('.fx-doc-rels .fx-rel-form > select').nth(1).selectOption('subset-of');
  await page.click('.fx-rel-add-doc');
  await settled();
  check('a relation to an earlier sentence can be added while that sentence still has a step to do',
    /\(s1x :subset-of s2x\)/.test(await exported()), await page.textContent('#toast'));
  await page.locator('.fx-doc-rels .fx-rel-add > summary').click();
  await page.click('.fx-sentences li >> nth=1');
  await page.waitForFunction(() => /第 2 句/.test(document.querySelector('.fx-title')?.textContent || ''));

  // ---- a person's own tool calls, in expert mode
  // (the block was opened for an earlier sentence, and stays as it was left)
  if (!(await page.evaluate(() => document.querySelector('.fx-tools').open))) await page.locator('.fx-tools > summary').click();
  await page.waitForSelector('.fx-tool-form');
  const offered = await page.$$eval('.fx-tool-pick option', (e) => e.map((x) => x.value));
  await page.selectOption('.fx-tool-pick', 'propbank_lookup');
  check("under a sentence's tool calls, a person can call the procedure's tools: they are listed, and the document's language is filled in",
    ['propbank_lookup', 'search_annotations', 'search_guidelines'].every((x) => offered.includes(x)) && (await page.inputValue('.fx-tool-arg[data-arg="language"]')) === 'zh', offered.join());
  await page.click('.fx-tool-call');
  check('a parameter the tool needs is asked for', /lemmas/.test(await page.textContent('.fx-tool-form .err')) && !(await page.$('.fx-asked')));
  await page.fill('.fx-tool-arg[data-arg="lemmas"]', '吃, 喝');
  await page.locator('.fx-tool-arg[data-arg="lemmas"]').press('Enter');
  await page.waitForSelector('.fx-asked', { timeout: 60000 });
  check('the answer is what the model would get, marked as asked by hand; the sentence on screen stays (Enter in the form is not "next sentence")',
    /propbank_lookup\(\{"lemmas":\["吃","喝"\],"language":"zh"\}\)/.test(await page.textContent('.fx-asked summary')) && /手动/.test(await page.textContent('.fx-asked summary'))
      && /吃/.test(await page.textContent('.fx-asked')) && /第 2 句/.test(await page.textContent('.fx-title')), (await page.textContent('.fx-asked')).slice(0, 200));
  await page.locator('.fx-tools > summary').click();

  // ---- the whole document: its text, and the relations that reach across sentences
  await page.click('.fx-whole');
  await page.waitForSelector('.fx-article');
  check('"全文" shows the whole text in the middle, a line a sentence',
    (await page.$$eval('.fx-article .fx-art-row', (e) => e.length)) === 14 && (await page.getAttribute('.fx-whole', 'aria-pressed')) === 'true'
      && /全文/.test(await page.textContent('.fx-title')) && (await page.$('.fx-sentences li[aria-selected="true"]')) === null);
  const groups = await page.$$eval('.fx-doc-rels .fx-rel-name', (e) => e.map((x) => x.textContent.replace(/\s*\d+$/, '')));
  const rows = await page.$$eval('.fx-doc-rels .fx-rel', (e) => e.map((x) => x.textContent));
  check('below it, every temporal and coreference relation of the document, each saying its sentence; the modal ones stay in their sentences',
    groups.join() === '时间,共指' && rows.length >= 14 && rows.every((r) => /^句\d+/.test(r)) && !rows.some((r) => /affirmative/.test(r)), `${groups.join()} | ${rows.length} | ${rows[0]}`);
  // (two relations join these two nodes: the one the model wrote, and the one added above)
  const rel = page.locator('.fx-doc-rels .fx-rel[data-a="s1x"][data-b="s2x"]').last();
  await rel.hover();
  const lit = await page.$$eval('.fx-article .fx-tok.on', (e) => e.map((x) => `${x.closest('.fx-sentence').dataset.s}:${x.textContent}`));
  check('pointing at a relation marks the words of both its ends in the text', lit.some((x) => x.startsWith('1:')) && lit.some((x) => x.startsWith('2:')) && lit.every((x) => /^[12]:/.test(x)), lit.join(' '));
  await page.locator('.fx-article .fx-sentence[data-s="2"] .fx-tok.on').first().hover();
  const marked = await page.$$eval('.fx-doc-rels .fx-rel.on', (e) => e.map((x) => `${x.dataset.a}>${x.dataset.b}`));
  check('and pointing at a word marks the relations it is in', marked.includes('s1x>s2x') && marked.every((x) => /s2x/.test(x)), marked.join(' '));
  await rel.locator('select').selectOption('same-event');
  await settled();
  await page.waitForSelector('.fx-doc-rels .fx-rel[data-a="s1x"][data-b="s2x"]');
  check("a relation's label is changed there as in a sentence, and the view stays", /\(s1x :same-event s2x\)/.test(await exported()) && !!(await page.$('.fx-article')));
  await page.locator('.fx-doc-rels .fx-rel-add > summary').click();
  await page.waitForSelector('.fx-end-pick.active');
  await page.locator('.fx-article .fx-sentence[data-s="3"] .fx-tok').first().click();
  await page.locator('.fx-article .fx-sentence[data-s="6"] .fx-tok').first().click();
  const ends = await page.$$eval('.fx-end-pick .fx-end-what', (e) => e.map((x) => x.value));
  check('a new relation takes its ends from words clicked in the text, one after the other', ends.join() === 's3x,s6x', ends.join());
  await page.locator('.fx-doc-rels .fx-rel-form > select').nth(1).selectOption('after');
  await page.click('.fx-rel-add-doc');
  await settled();
  await page.waitForSelector('.fx-doc-rels .fx-rel[data-a="s3x"][data-b="s6x"]');
  const sixth = (await exported()).split('# :: snt6')[1].split('# :: snt7')[0];
  check('and is kept with the later of its two sentences', /\(s3x :after s6x\)/.test(sixth) && /^句6/.test(await page.textContent('.fx-doc-rels .fx-rel[data-a="s3x"][data-b="s6x"]')), sixth.slice(-200));
  await page.click('.fx-doc-rels .fx-rel[data-a="s3x"][data-b="s6x"] .fx-rel-del');
  await settled();
  await page.waitForFunction(() => !document.querySelector('.fx-doc-rels .fx-rel[data-a="s3x"][data-b="s6x"]'));
  check('a relation is removed there too', !/\(s3x :after s6x\)/.test(await exported()));
  // the sentences are together; temporal and coreference are two panes below; the graphs are folded at the bottom
  const folded = await page.evaluate(() => ({
    rows: document.querySelectorAll('.fx-article > .fx-art-row').length, inText: document.querySelectorAll('.fx-article .fx-art-umr').length,
    panes: [...document.querySelectorAll('.fx-doc-rels .fx-rel-group')].map((g) => `${g.dataset.group}:${getComputedStyle(g.querySelector('.fx-rel-rows')).overflowY}`).join(),
    sideBySide: (() => { const [a, b] = [...document.querySelectorAll('.fx-doc-rels .fx-rel-group')].map((g) => g.getBoundingClientRect()); return Math.abs(a.top - b.top) < 2 && b.left > a.right - 1; })(),
    groups: [...new Set([...document.querySelectorAll('.fx-doc-below .fx-rel')].map((x) => x.dataset.group))].sort().join(),
    umrOpen: document.querySelector('.fx-doc-umr').open, umrMade: !!document.querySelector('.fx-doc-umr pre'),
    vars: document.querySelectorAll('.fx-article.vars .fx-tok[data-vars]').length, tools: !!document.querySelector('.fx-main.whole .fx-top .fx-tools'),
  }));
  check('the sentences are together; temporal and coreference are two panes side by side, each scrolling by itself; the graphs are folded at the bottom',
    folded.rows === 14 && folded.inText === 0 && folded.panes === 'temporal:auto,coref:auto' && folded.sideBySide && folded.groups === 'coref,temporal'
      && !folded.umrOpen && !folded.umrMade && folded.vars > 0 && folded.tools, JSON.stringify(folded));
  // the panes move together
  await page.setViewportSize({ width: 1280, height: 620 });
  await page.evaluate(() => { document.querySelector('.fx-article').scrollTop = 0; });
  await page.waitForTimeout(600);
  const follows = await page.evaluate(async () => {
    const article = document.querySelector('.fx-article');
    const pane = document.querySelector('.fx-rel-group[data-group="temporal"] .fx-rel-rows');
    const firstIn = (p) => { const top = p.getBoundingClientRect().top; return Number([...p.querySelectorAll(':scope > [data-s]')].find((r) => r.getBoundingClientRect().bottom > top + 3)?.dataset.s); };
    const before = pane.scrollTop;
    const row = article.querySelector('.fx-art-row[data-s="9"]');
    article.scrollTop += row.getBoundingClientRect().top - article.getBoundingClientRect().top;
    await new Promise((r) => setTimeout(r, 300));
    return { scrollable: pane.scrollHeight > pane.clientHeight, before, after: pane.scrollTop, text: firstIn(article), pane: firstIn(pane), max: pane.scrollHeight - pane.clientHeight };
  });
  check('scrolling the text brings the panes below to the relations of the sentence now at its top',
    follows.scrollable && follows.after > follows.before && (follows.pane >= follows.text || follows.after >= follows.max - 2), JSON.stringify(follows));
  await page.waitForTimeout(400);
  await page.evaluate(() => { for (const p of document.querySelectorAll('.fx-rel-rows')) p.scrollTop = 0; });
  const end = page.locator('.fx-rel-group[data-group="temporal"] .fx-rel-rows .fx-end[data-var^="s2"]').first();
  await end.hover();
  await page.waitForTimeout(300);
  const back = await page.evaluate(() => { const a = document.querySelector('.fx-article').getBoundingClientRect(); const r = document.querySelector('.fx-art-row[data-s="2"]').getBoundingClientRect(); return r.top >= a.top - 1 && r.bottom <= a.bottom + 1; });
  check("pointing at an end of a relation brings the text to that end's sentence", back);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.setViewportSize({ width: 1280, height: 900 });
  // opened, every sentence's graph with its modal relations (variable and concept)
  await page.locator('.fx-doc-umr > summary').click();
  await page.waitForSelector('.fx-doc-umr-body pre');
  await page.locator('.fx-art-umr[data-s="4"] .fx-concept[data-var="s4x"]').hover();
  const lit4 = await page.$$eval('.fx-article .fx-art-row .fx-tok.on', (e) => e.map((x) => `${x.closest('.fx-sentence').dataset.s}:${x.textContent}`));
  const layout = await page.evaluate(() => ({
    umr: document.querySelectorAll('.fx-doc-umr-body .fx-art-umr pre[data-umr]').length,
    groups: [...new Set([...document.querySelectorAll('.fx-doc-umr-body .fx-rel')].map((x) => x.dataset.group))].join(),
    modal: document.querySelector('.fx-doc-umr-body .fx-rel .fx-end-concept')?.textContent || '',
    last: document.querySelector('.fx-main').lastElementChild.className,
  }));
  check("opened, the bottom has every sentence's UMR with its modal relations only (variable and concept); pointing at a concept marks its words in the text",
    layout.umr === 14 && layout.groups === 'modal' && layout.modal.length > 0 && /fx-doc-umr/.test(layout.last)
      && lit4.length > 0 && lit4.every((x) => x.startsWith('4:')), JSON.stringify(layout) + lit4.join(' '));
  await page.evaluate(() => document.querySelectorAll('.fx-doc-below details[open]').forEach((d) => { d.open = false; }));
  await page.waitForFunction(() => !document.querySelector('.fx-article.picking'));
  await page.locator('.fx-article .fx-art-row .fx-sentence[data-s="4"] .fx-tok[data-vars]').first().click();
  check('a click on a word marks its node in the graph and in the relations', (await page.$$eval('.fx-main .same', (e) => e.length)) >= 2);
  await page.locator('.fx-article .fx-art-row .fx-sentence[data-s="4"] .fx-tok[data-vars]').first().click();
  await page.locator('.fx-doc-umr > summary').click();
  await page.waitForFunction(() => !document.querySelector('.fx-doc-umr pre'));
  await page.locator('.fx-article .fx-art-row').nth(6).locator('.fx-art-num').click();
  await page.waitForFunction(() => /第 7 句/.test(document.querySelector('.fx-title')?.textContent || ''));
  check("a sentence's number goes back to that sentence alone", (await page.getAttribute('.fx-whole', 'aria-pressed')) === 'false' && !(await page.$('.fx-article'))
    && (await page.getAttribute('.fx-sentences li >> nth=6', 'aria-selected')) === 'true');

  // ---- words nobody chose, of a word the sentence has twice: a person says which place
  await importDoc('rep', '海绵吃海绵。');
  await page.evaluate(async () => {
    const { py } = await import('./js/infra/py.js');
    const { afterChange } = await import('./js/state/session.js');
    await py('distribute_generated', { model: 'by hand', sentences: [{ index: 1, graph: '(s1x / 吃-01 :aspect activity :ARG0 (s1x2 / 海绵) :ARG1 (s1x3 / 海绵))',
      alignment: { s1x: [3, 3] }, document: '(s1s0 / sentence)' }] });
    await afterChange();
  });
  await page.waitForSelector('.fx-flag.guessed');
  const guessed = await page.$$eval('.fx-flag.guessed', (e) => e.map((x) => x.textContent));
  check('two nodes of a word written twice, given no words by the model: each has a place, and both are listed to look at',
    guessed.length === 2 && /^s1x2: 1-2$/m.test(await exported()) && /^s1x3: 4-5$/m.test(await exported()), guessed.join(' | '));
  await page.locator('.fx-flag.guessed button').first().click();
  await page.waitForSelector('.fx-pick .fx-place');
  const places = await page.$$eval('.fx-pick .fx-place', (e) => e.map((x) => `${x.dataset.span}${x.classList.contains('now') ? '*' : ''}`));
  await page.locator('.fx-pick .fx-place').nth(1).hover();
  const lit2 = await page.$$eval('.fx-sentence .fx-tok.on', (e) => e.map((x) => x.dataset.k).join());
  check('clicked there, the places the word is written are offered, the present one marked; pointing at one marks it in the sentence',
    places.join() === '1-2*,4-5' && lit2 === '4,5', `${places.join()} | ${lit2}`);
  await page.locator('.fx-pick .fx-place.now').click();
  await settled();
  await page.waitForFunction(() => document.querySelectorAll('.fx-flag.guessed').length === 1);
  const said = await page.evaluate(async () => {
    const { py } = await import('./js/infra/py.js');
    const n = (await py('graph', { i: 0 })).nodes.find((x) => x.var === 's1x2');
    return `${n.align}/${n.auto}`;
  });
  check('choosing the present place confirms it: it is the node\'s own now, and no longer listed', said === '1-2/false' && (await page.$('.fx-pick')) === null, said);
  await page.locator('.fx-umr .fx-concept[data-var="s1x3"]').click();
  await page.waitForSelector('.fx-pop .fx-confirm-align');
  check("the box of a concept whose words nobody chose offers to confirm them or choose another place", /对着第 4-5 个 token/.test(await page.textContent('.fx-pop-where')));
  await page.click('.fx-pop .fx-confirm-align');
  await page.waitForSelector('.fx-pick .fx-place.now');
  await page.locator('.fx-pick .fx-place.now').click();
  await settled();
  await page.waitForFunction(() => !document.querySelector('.fx-flag.guessed'));
  check('confirmed from there, nothing of the sentence is a guess any more', /^s1x3: 4-5$/m.test(await exported()));

  // ---- apprentice
  const docsMade = calls.generatedDoc.length;
  await importDoc('ap', '玳瑁是海龟。\n它们吃海绵。');
  await mode('apprentice');
  await page.waitForSelector('.ap-main');
  const jevBefore = calls.jev;
  check('nothing is generated for an apprentice: the sentence waits to be started',
    /开始这一句/.test(await page.textContent('.ap-main')) && calls.generatedDoc.length === docsMade);
  await page.click('.ap-main');
  await settled();
  await page.waitForSelector('.ap-answer');
  let card = await page.textContent('.ap-card');
  check('the first step is on screen alone: what it decides, and its answer',
    /sent_type/.test(card) && /决定它是哪一类/.test(card) && /predicate/.test(await page.textContent('.ap-answer')) && calls.jev > jevBefore, card.slice(0, 160));
  check('its piece of the sentence is marked', (await page.$$eval('.ap-sentence .tok.on', (e) => e.length)) > 0);
  await page.locator('.ap-top strong').click();
  await page.keyboard.press('Enter');
  await settled();
  await page.waitForFunction(() => /predicate/.test(document.querySelector('.ap-head')?.textContent || ''), null, { timeout: 60000 });
  card = await page.textContent('.ap-card');
  check('Enter confirms it and runs the next step, which shows what it looked up and what it hands on',
    /查 PropBank/.test(card) && /它查了什么/.test(card) && /它把这一块再分成/.test(card), card.slice(0, 200));
  check('the graph so far is beside the step, as a drawing', !!(await page.$('.ap-cols .ap-graph .graph-panel')) && !!(await page.$('.ap-cols .ap-side .ap-card')));
  let lines = await page.$$eval('.ap-outline li', (e) => e.map((x) => `${x.getAttribute('aria-selected')}:${x.textContent}`));
  check('how the sentence is cut is listed: the whole sentence, and under it the pieces it was cut into, with their kinds',
    lines.length >= 2 && /^true:●.*predicate/.test(lines[0]) && lines.slice(1).every((l) => /^false:○\w+/.test(l)), lines.join(' | '));
  check('the step says where its piece comes from: its kind was decided by sent_type', /类型由 sent_type 判定：predicate/.test(await page.textContent('.ap-place')));

  await page.click('.ap-open-edit');
  const json = JSON.parse(await page.inputValue('.ap-edit'));
  json.graph.nodes[0].concept = '是-01';
  await page.fill('.ap-edit', JSON.stringify(json));
  await page.click('.ap-save');
  await settled();
  check('a step can be corrected by hand', /是-01/.test(await page.evaluate(() => document.querySelector('.ap-graph')?.innerText || '')));
  // the next step (a sent_type of the placeholder) is run, then run again with a hint
  await page.waitForSelector('.ap-main');
  await page.click('.ap-main');
  await settled();
  await page.waitForSelector('.ap-open-hint');
  const jev2 = calls.jev;
  await page.locator('.ap-top strong').click();
  await page.keyboard.press('Tab');
  await page.fill('.ap-hint', '这是一个名词');
  await page.press('.ap-hint', 'Enter');
  await settled();
  check('Tab opens the hint, and the step runs again with it', calls.jev > jev2 && JSON.stringify(calls.jevStates || []).includes('这是一个名词'));

  // on to the end of the sentence, the next sentence, then the document wave
  for (let k = 0; k < 12; k++) {
    await page.waitForSelector('.ap-main');
    const text = await page.textContent('.ap-main');
    if (/下一句|进入文档级/.test(text)) break;
    await page.click('.ap-main');
    await settled();
  }
  check('when the steps of a sentence are done, the next sentence is offered', /下一句/.test(await page.textContent('.ap-main')), await page.textContent('.ap-card'));
  // a finished sentence is not only to be looked at: any step of it opens, from the outline or from the drawing
  lines = await page.$$eval('.ap-outline li', (e) => e.map((x) => x.textContent));
  await page.click('.ap-outline li >> nth=1');
  await page.waitForFunction(() => document.querySelector('.ap-outline li:nth-child(2)')?.getAttribute('aria-selected') === 'true');
  await settled();
  check('a step of a finished sentence opens from the outline, with its answer, and can still be corrected or run again with a hint',
    lines.every((l) => /^✓/.test(l)) && !!(await page.$('.ap-answer')) && !!(await page.$('.ap-open-edit')) && /做完了/.test(await page.textContent('.ap-done'))
      && /下一句/.test(await page.textContent('.ap-main')), lines.join(' | '));
  await page.click('.ap-graph .graph-svg .g-node >> nth=0');
  await settled();
  check('a node of the drawing opens the step that wrote it', (await page.getAttribute('.ap-outline li >> nth=0', 'aria-selected')) === 'true', await page.textContent('.ap-head'));
  await page.click('.ap-view button >> nth=1');
  await page.waitForSelector('.ap-umr');
  check('the graph can be read as UMR text instead', /\(s1x \/ 是-01/.test(await page.textContent('.ap-umr')) && !(await page.$('.ap-graph .graph-panel')), await page.textContent('.ap-umr'));
  await page.click('.ap-outline li >> nth=1');
  await settled();
  await page.click('.ap-umr .ap-var[data-var="s1x"] >> nth=0');
  await settled();
  check('a variable of the UMR text opens the step that wrote it, as a box of the drawing does, and that step\'s nodes are marked in the text',
    (await page.getAttribute('.ap-outline li >> nth=0', 'aria-selected')) === 'true'
      && (await page.$$eval('.ap-umr .ap-var.on', (e) => e.map((x) => x.dataset.var))).includes('s1x'), await page.textContent('.ap-umr'));
  await page.click('.ap-view button >> nth=0');
  await page.waitForSelector('.ap-graph .graph-panel');
  await page.click('.ap-main');
  await settled();
  for (let k = 0; k < 12; k++) {
    await page.waitForSelector('.ap-main');
    if (/进入文档级/.test(await page.textContent('.ap-main'))) break;
    await page.click('.ap-main');
    await settled();
  }
  check('after the last sentence, the document wave', /进入文档级/.test(await page.textContent('.ap-main')));
  await page.click('.ap-main');
  await settled();
  await page.waitForSelector('.ap-main');
  check('which starts at the first sentence', /① 句子图/.test(await page.textContent('.ap-waves')) && (await page.getAttribute('.ap-waves button >> nth=1', 'aria-pressed')) === 'true'
    && /第 1 句/.test(await page.textContent('.ap-top')));
  await page.click('.ap-main');
  await settled();
  await page.waitForSelector('.ap-answer');
  check('its first step is the modal rule, explained', /modal/.test(await page.textContent('.ap-head')) && /规则/.test(await page.textContent('.ap-card')));

  check('the mode is kept for the next visit', await page.evaluate(() => JSON.parse(localStorage.getItem('skillparse_mode')) === 'apprentice'));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
