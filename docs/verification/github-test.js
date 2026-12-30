/**
 * index.html with GitHub (js/services/github.js, js/components/github-ui.js, js/modes/moderate): annotation as
 * pull requests, moderation as a merge.
 *
 *   1. The token is a setting. An annotator opens a .txt file of a repository, annotates it and
 *      submits: a branch annotate/<login>/<file> with the .umr, and a pull request to the base branch.
 *   2. A second annotator, without write access, does the same through a fork; submitting again
 *      updates the same pull request.
 *   3. The moderator names the repository only: its annotation pull requests are listed by file,
 *      each with a tick, and the page compares them with AnCast++ (sentence,
 *      modal, temporal, coreference and comprehensive F; identical sentences); sentences everybody
 *      agrees on are taken as they are.
 *   4. A sentence that differs shows the two annotations side by side with the differing lines
 *      marked, the list of differences, and what a model says about them.
 *   5. The moderator takes one annotator's sentence, or changes it by hand (expert mode), and
 *      merges: a branch adjudicate/…, a pull request that says what was compared and decided,
 *      merged into the base branch; the annotators' pull requests are closed.
 *
 * GitHub is a stand-in kept in this script (a repository, its branches, files and pull requests);
 * models are stand-ins (_skillparse-mocks.js); Pyodide comes from the CDN.
 * Run: npm run test:browser -- github-test.js
 */
const { launchBrowser } = require('./_browser');
const BASE = process.env.BASE || 'http://localhost:8899';

let pass = 0, fail = 0;
const check = (label, ok, extra = '') => {
  (ok ? pass++ : fail++);
  console.log(`  ${ok ? '✓' : '✖'} ${label}${extra ? '\n      ' + extra : ''}`);
};

/** A GitHub of one repository, acme/corpus, with what the page asks of it. */
function fakeGitHub() {
  const users = { 'tok-alice': { login: 'alice', push: true }, 'tok-bob': { login: 'bob', push: false }, 'tok-mod': { login: 'mona', push: true } };
  const repos = { 'acme/corpus': { branches: { main: { 'docs/turtle.txt': '玳瑁是海龟。\n它们吃海绵。\n海绵很多。\n', 'README.md': '# corpus\n' } } } };
  const pulls = [];
  const comments = [];
  const log = [];
  const sha = (text) => { let n = 7; for (const c of String(text)) n = (n * 33 + c.charCodeAt(0)) >>> 0; return n.toString(16).padStart(8, '0').repeat(5); };
  const head = (r, b) => sha(JSON.stringify(repos[r].branches[b]) + b);
  const pullJson = (p) => ({ number: p.number, title: p.title, body: p.body, state: p.state, html_url: `https://github.com/acme/corpus/pull/${p.number}`,
    user: { login: p.login }, updated_at: '2026-11-26T00:00:00Z', merged: p.merged,
    head: { ref: p.branch, sha: head(p.repo, p.branch), repo: { name: p.repo.split('/')[1], owner: { login: p.repo.split('/')[0] } } }, base: { ref: p.base } });
  async function handle(route) {
    const req = route.request();
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const user = users[(req.headers().authorization || '').replace('Bearer ', '')];
    if (!user) return json(401, { message: 'Bad credentials' });
    const url = new URL(req.url());
    const path = decodeURIComponent(url.pathname);
    const body = req.postData() ? JSON.parse(req.postData()) : {};
    log.push(`${user.login} ${req.method()} ${path}`);
    if (path === '/user') return json(200, { login: user.login });
    const m = /^\/repos\/([^/]+\/[^/]+)(\/.*)?$/.exec(path);
    const repo = m && repos[m[1]];
    if (!m) return json(404, { message: 'Not Found' });
    const rest = m[2] || '';
    if (rest === '/forks' && req.method() === 'POST') {
      const mine = `${user.login}/${m[1].split('/')[1]}`;
      repos[mine] ||= { branches: JSON.parse(JSON.stringify(repo.branches)) };
      return json(202, { full_name: mine });
    }
    if (!repo) return json(404, { message: 'Not Found' });
    const writes = m[1].startsWith(user.login + '/') || (m[1] === 'acme/corpus' && user.push);
    if (rest === '') return json(200, { default_branch: 'main', permissions: { push: writes } });
    let x;
    if ((x = /^\/git\/trees\/(.+)$/.exec(rest))) {
      const b = repo.branches[x[1]] ? x[1] : Object.keys(repo.branches).find((n) => head(m[1], n) === x[1]);
      return json(200, { tree: Object.keys(repo.branches[b] || {}).map((p) => ({ path: p, type: 'blob', sha: sha(repo.branches[b][p]) })) });
    }
    if (rest === '/branches') return json(200, Object.keys(repo.branches).map((name) => ({ name, commit: { sha: head(m[1], name) } })));
    if ((x = /^\/git\/ref\/heads\/(.+)$/.exec(rest))) return repo.branches[x[1]] ? json(200, { object: { sha: head(m[1], x[1]) } }) : json(404, { message: 'Not Found' });
    if (rest === '/git/refs' && req.method() === 'POST') {
      if (!writes) return json(403, { message: 'Resource not accessible' });
      const up = repos['acme/corpus'];
      const from = Object.keys(up.branches).find((b) => head('acme/corpus', b) === body.sha);
      repo.branches[body.ref.replace('refs/heads/', '')] = JSON.parse(JSON.stringify(from ? up.branches[from] : repo.branches.main));
      return json(201, { ref: body.ref });
    }
    if ((x = /^\/contents\/(.+)$/.exec(rest))) {
      if (req.method() === 'PUT') {
        if (!writes) return json(403, { message: 'Resource not accessible' });
        const had = repo.branches[body.branch]?.[x[1]];
        if (had !== undefined && body.sha !== sha(had)) return json(409, { message: 'sha does not match' });
        repo.branches[body.branch][x[1]] = Buffer.from(body.content, 'base64').toString('utf8');
        return json(200, { content: { path: x[1] } });
      }
      const ref = url.searchParams.get('ref');
      const branch = repo.branches[ref] ? ref : Object.keys(repo.branches).find((b) => head(m[1], b) === ref);
      const text = repo.branches[branch]?.[x[1]];
      if (text === undefined) return json(404, { message: 'Not Found' });
      if ((req.headers().accept || '').includes('raw')) return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: text });
      return json(200, { sha: sha(text), path: x[1] });
    }
    if (rest === '/pulls' && req.method() === 'POST') {
      const [owner, branch] = body.head.includes(':') ? body.head.split(':') : ['acme', body.head];
      const p = { number: pulls.length + 1, title: body.title, body: body.body, state: 'open', login: user.login, repo: `${owner}/corpus`, branch, base: body.base, merged: false };
      pulls.push(p);
      return json(201, pullJson(p));
    }
    if (rest === '/pulls') {
      const want = url.searchParams.get('head');
      return json(200, pulls.filter((p) => p.state === 'open' && (!want || want === `${p.repo.split('/')[0]}:${p.branch}`)).map(pullJson));
    }
    if ((x = /^\/pulls\/(\d+)\/files$/.exec(rest))) {
      const p = pulls[Number(x[1]) - 1];
      const mine = repos[p.repo].branches[p.branch];
      return json(200, Object.keys(mine).filter((f) => mine[f] !== repo.branches[p.base][f]).map((filename) => ({ filename })));
    }
    if ((x = /^\/pulls\/(\d+)\/merge$/.exec(rest))) {
      const p = pulls[Number(x[1]) - 1];
      if (!user.push) return json(403, { message: 'Resource not accessible' });
      Object.assign(repo.branches[p.base], repos[p.repo].branches[p.branch]);
      Object.assign(p, { state: 'closed', merged: true });
      return json(200, { merged: true });
    }
    if ((x = /^\/pulls\/(\d+)$/.exec(rest)) && req.method() === 'PATCH') {
      Object.assign(pulls[Number(x[1]) - 1], body);
      return json(200, pullJson(pulls[Number(x[1]) - 1]));
    }
    if ((x = /^\/issues\/(\d+)\/comments$/.exec(rest))) {
      comments.push({ number: Number(x[1]), body: body.body, login: user.login });
      return json(201, {});
    }
    return json(404, { message: `Not Found: ${req.method()} ${path}` });
  }
  return { handle, repos, pulls, comments, log };
}

(async () => {
  const { calls, systemone, chat } = require('./_skillparse-mocks.js')();
  const hub = fakeGitHub();
  const proxy = process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`, '--proxy-bypass-list=localhost;127.0.0.1'] : [];
  const browser = await launchBrowser({ args: proxy });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: 'zh-CN' });
  await ctx.route('https://openrouter.ai/api/v1/systemone', systemone);
  await ctx.route('https://openrouter.ai/api/v1/chat/completions', chat);
  await ctx.route('https://api.github.com/**', hub.handle);
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('annotator_secrets')) localStorage.setItem('annotator_secrets', JSON.stringify({ apiKeys: { openrouter: 'test-key' } }));
    localStorage.setItem('skillparse_lang', 'zh');
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const settled = async () => {
    await page.waitForTimeout(150);
    await page.waitForFunction(() => (document.body.dataset.running || '0') === '0', null, { timeout: 180000 });
    await page.waitForTimeout(400);
  };
  const mode = async (m) => { await page.click(`#mode-switch button[data-mode="${m}"]`); await settled(); };
  const asUser = (tok) => page.evaluate((v) => {
    const s = JSON.parse(localStorage.getItem('annotator_secrets'));
    s.github = v;
    localStorage.setItem('annotator_secrets', JSON.stringify(s));
  }, tok);
  const openFile = async () => {
    await page.click('#btn-github');
    await page.click('#menu-github [data-github="open"]');
    await page.fill('#modal .gh-repo', 'acme/corpus');
    await page.click('#modal .gh-list');
    await page.waitForSelector('#modal .gh-files option');
    const listed = await page.$$eval('#modal .gh-files option', (o) => o.map((x) => x.value));
    await page.selectOption('#modal .gh-files', 'docs/turtle.txt');
    await page.waitForSelector('#modal .gh-open-go:not([disabled])');
    await page.click('#modal .gh-open-go');
    await page.waitForFunction(() => document.getElementById('doc').value === 'turtle' && document.getElementById('modal').hidden
      && /就绪/.test(document.getElementById('status').textContent), null, { timeout: 60000 });
    return listed;
  };
  const generate = async () => {
    await mode('expert');
    await page.waitForSelector('.fx-start .fx-generate');
    await page.click('.fx-start .fx-generate');
    await page.waitForFunction(() => document.querySelectorAll('.fx-sentences li.made').length === 3, null, { timeout: 120000 });
    await settled();
  };
  const submit = async () => {
    await page.click('#btn-github');
    await page.click('#menu-github [data-github="submit"]');
    await page.waitForSelector('#modal .gh-submit-go');
    await page.click('#modal .gh-submit-go');
    await page.waitForSelector('#modal .gh-done a', { timeout: 30000 });
    const text = await page.textContent('#modal .gh-done');
    await page.click('#modal-close');
    return text;
  };

  await page.goto(`${BASE}/index.html`);
  await page.waitForFunction(() => /就绪/.test(document.getElementById('status').textContent), null, { timeout: 180000 });

  // ---- 1. alice: the token, a file opened, annotated, submitted
  console.log('\n1. an annotator with write access');
  await page.click('#btn-settings');
  await page.fill('#key-github', 'tok-alice');
  await page.click('#modal button:text-is("保存")');
  check('the GitHub token is a setting, kept with the keys in this browser',
    await page.evaluate(() => JSON.parse(localStorage.getItem('annotator_secrets')).github === 'tok-alice'));
  const listed = await openFile();
  check('the files of the repository are listed (.txt and .umr only), and one opens as a document',
    listed.join() === 'docs/turtle.txt' && await page.evaluate(() => document.getElementById('doc').value === 'turtle'), listed.join());
  await generate();
  let done = await submit();
  const alicePull = hub.pulls[0];
  const aliceFile = hub.repos['acme/corpus'].branches['annotate/alice/docs-turtle']?.['docs/turtle.umr'] || '';
  check('submitting writes the .umr to the branch annotate/<login>/<file> and opens a pull request to the base branch',
    /pull request #1/.test(done) && alicePull?.branch === 'annotate/alice/docs-turtle' && alicePull.base === 'main' && alicePull.login === 'alice'
      && /# :: snt1/.test(aliceFile) && /\(s2x \/ 它-01/.test(aliceFile) && /:coref \(\(s1x :same-event s2x\)\)/.test(aliceFile), `${done} · ${JSON.stringify(alicePull)}`);
  check('the base branch is untouched', hub.repos['acme/corpus'].branches.main['docs/turtle.umr'] === undefined);

  // ---- 2. bob: no write access, a fork; his annotation differs in sentence 2
  console.log('\n2. an annotator without write access');
  await asUser('tok-bob');
  await mode('manual');
  await openFile();
  await generate();
  // (temporal and coreference relations are changed with the whole document)
  await page.click('.fx-whole');
  await page.waitForSelector('.fx-doc-rels .fx-rel[data-a="s1x"][data-b="s2x"]');
  await page.locator('.fx-doc-rels .fx-rel[data-a="s1x"][data-b="s2x"] select.fx-rel-label').selectOption('subset-of');
  await settled();
  await page.click('.fx-sentences li >> nth=1');
  await page.waitForSelector('.fx-main .fx-rel');
  await page.click('.fx-graph > summary');
  await page.waitForSelector('.fx-graph .graph-svg [data-var="s2x"] .g-concept.editable');
  await page.click('.fx-graph .graph-svg [data-var="s2x"] .g-concept.editable');
  await page.fill('.fx-pop-input', '它们-01');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  done = await submit();
  const bobFile = hub.repos['bob/corpus']?.branches['annotate/bob/docs-turtle']?.['docs/turtle.umr'] || '';
  check('without write access the repository is forked, and the pull request comes from the fork',
    /pull request #2/.test(done) && hub.pulls[1]?.repo === 'bob/corpus' && /它们-01/.test(bobFile) && /:subset-of/.test(bobFile)
      && hub.log.some((l) => l === 'bob POST /repos/acme/corpus/forks'), `${done} · ${JSON.stringify(hub.pulls[1])}`);
  done = await submit();
  check('submitting again updates the same pull request', /pull request #2/.test(done) && /已更新/.test(done) && hub.pulls.length === 2, done);

  // ---- 3. the moderator
  console.log('\n3. the moderator: the pull requests found and compared');
  await asUser('tok-mod');
  await mode('moderate');
  await page.waitForSelector('.md-setup .md-find');
  check('the setup asks for the repository and, if one likes, a keyword of the file name: no branch',
    await page.inputValue('.md-setup .gh-repo') === 'acme/corpus' && !(await page.$('.md-setup .gh-branch')) && !!(await page.$('.md-setup .md-keyword')));
  // an annotation may also simply be on a branch: carol's, of another file, with no pull request;
  // and a branch that has nothing of its own is not one
  hub.repos['acme/corpus'].branches.carol = { ...hub.repos['acme/corpus'].branches.main, 'docs/other.umr': '# :: snt1\nIndex: 1\nWords: x\n' };
  hub.repos['acme/corpus'].branches.idle = { ...hub.repos['acme/corpus'].branches.main };
  await page.fill('.md-setup .md-keyword', 'nothing-like-this');
  await page.click('.md-setup .md-find');
  await page.waitForSelector('.md-setup .warn');
  check('a keyword of the file name that matches nothing finds nothing', !(await page.$('.md-group')));
  await page.fill('.md-setup .md-keyword', '');
  await page.click('.md-setup .md-find');
  await page.waitForSelector('.md-pulls li');
  const allGroups = await page.$$eval('.md-group', (e) => e.map((x) => `${x.querySelector('.md-file').textContent}: ${[...x.querySelectorAll('.md-pulls li')].map((l) => l.textContent).join(' | ')}`));
  check('with no keyword every annotated file is listed, whatever branch its annotations are on: pull requests, and a branch that holds the file itself',
    allGroups.length === 2 && /^docs\/turtle\.umr: alice#1.*\| bob#2/.test(allGroups[0]) && /^docs\/other\.umr: carol分支 carol$/.test(allGroups[1]), allGroups.join(' || '));
  await page.fill('.md-setup .md-keyword', 'TURTLE');
  await page.press('.md-setup .md-keyword', 'Enter');
  await page.waitForFunction(() => document.querySelectorAll('.md-group').length === 1);
  const groups = await page.$$eval('.md-group', (e) => e.map((x) => x.querySelector('.md-file').textContent));
  const found = await page.$$eval('.md-pulls li', (e) => e.map((x) => x.textContent));
  check('a keyword keeps the files whose name has it: one file, its annotations from the different branches, each with a tick',
    groups.join() === 'docs/turtle.umr' && found.length === 2 && /alice#1/.test(found[0]) && /bob#2/.test(found[1])
      && (await page.$$eval('.md-pulls input:checked', (e) => e.length)) === 2, `${groups.join()} · ${found.join(' | ')}`);
  await page.click('.md-setup .md-start');
  await page.waitForSelector('.md-main .md-cols', { timeout: 120000 });
  await settled();
  const table = await page.$$eval('.md-agreement tbody tr', (r) => r.map((x) => [...x.querySelectorAll('td')].map((c) => c.textContent).join(' | ')));
  const heads = await page.$$eval('.md-agreement thead th', (h) => h.map((x) => x.textContent).join('|'));
  const cells = (table[0] || '').split(' | ');
  check('the agreement of the two by AnCast++: sentence graphs, modal, temporal, coreference, comprehensive; and the identical sentences',
    heads === '|句级图|情态|时间|共指|综合|完全一致的句子' && table.length === 1 && cells[0] === 'alice · bob' && cells.slice(1, 6).every((c) => /^\d+\.\d$/.test(c))
      && Number(cells[1]) < 100 && Number(cells[1]) > 50 && cells[2] === '100.0' && Number(cells[4]) < 100 && Number(cells[5]) < 100 && cells[6] === '2/3', `${heads} || ${table.join(' || ')}`);
  await page.waitForSelector('.md-list .md-left-n');
  const list = await page.$$eval('.md-list .fx-sentences li', (e) => e.map((x) => `${x.className}:${x.textContent}`));
  check('sentences everybody agrees on are done; the one that differs is open, with its F and how many differences it has to decide',
    /^seen:✓1/.test(list[0]) && /^new:○2.*\d\d\.\d2$/.test(list[1]) && /^seen:✓3/.test(list[2]), list.join(' || '));
  check('the page opens on the first sentence that differs, in a document of its own',
    /第 2 句/.test(await page.textContent('.md-main .fx-title')) && await page.evaluate(() => document.getElementById('doc').value === 'turtle.moderated'));

  // ---- 4. one sentence: a new version, both annotations beside it, and the places they differ in
  console.log('\n4. a sentence that differs: the new version, and both annotations beside it');
  const cols = await page.$$eval('.md-cols > .md-col', (e) => e.map((x) => `${x.classList.contains('md-new-version') ? 'new' : x.dataset.who}:${Math.round(x.getBoundingClientRect().left)}:${Math.round(x.getBoundingClientRect().top)}`));
  check('no annotation is the base: a new version, and beside it a column for each annotator\'s own annotation',
    cols.length === 3 && /^new:/.test(cols[0]) && /^alice:/.test(cols[1]) && /^bob:/.test(cols[2]) && new Set(cols.map((c) => c.split(':')[2])).size === 1
      && Number(cols[0].split(':')[1]) < Number(cols[1].split(':')[1]) && Number(cols[1].split(':')[1]) < Number(cols[2].split(':')[1])
      && !(await page.$('.md-base-all')) && !(await page.$('.md-use')) && !/蓝本/.test(await page.textContent('#focus'))
      && /\(s2x \/ 它-01/.test(await page.textContent('.md-other[data-who="alice"] .md-text'))
      && /它们-01/.test(await page.textContent('.md-other[data-who="bob"] .md-text'))
      && !/:same-event|:subset-of|:temporal/.test(await page.textContent('.md-cols')), cols.join(' | '));
  const marks = await page.$$eval('.md-main .md-text [class^="ad-"]', (e) => e.map((x) => `${x.className}:${x.textContent}`));
  check('in the new version what both have is plain; a place not decided yet has every reading, each in its annotator\'s colour and followed by their number',
    marks.length === 2 && marks.includes('ad-open who-c1:它-011') && marks.includes('ad-open who-c2:它们-012')
      && (await page.$$eval('.md-other header .md-who', (e) => e.map((x) => x.textContent).join())) === 'alice1,bob2'
      && /新的一份/.test(await page.textContent('.md-main-title')) && /alice1[\s\S]*bob2[\s\S]*橙底[\s\S]*蓝色[\s\S]*灰色/.test(await page.textContent('.md-legend')), marks.join(' | '));
  const changeRows = () => page.$$eval('.md-change:not(.closed)', (e) => e.map((x) => `${x.querySelector('.md-change-what').textContent} || ${[...x.querySelectorAll('.md-pick')].map((b) => b.textContent).join(',')}`));
  const rows = await changeRows();
  check('a place that differs is a card whose buttons are the readings themselves, each with whose it is, or one\'s own words; the document level is not shown in a sentence, only how many of its places are left',
    rows.length === 1 && /^概念s2x 它-01「它」 \|\| 它-011,它们-012,💬 用自己的话…$/.test(rows[0])
      && /文档级标注还有 1 处没定/.test(await page.textContent('.md-doc-left')) && !(await page.$('.md-doc-part')), rows.join(' ## '));
  // pointing at a node shows the same node in every graph, and its words in the sentence
  await page.hover('.md-new-version .md-graph-part .var-ref[data-var="s2x"]');
  const litHere = await page.$$eval('.md-main .fx-tok.on', (e) => e.map((x) => x.textContent).join(''));
  const sameNode = await page.$$eval('.md-cols .md-col', (e) => e.map((x) => x.querySelector('.md-line.lit')?.textContent.trim() || '').join(' | '));
  check('pointing at a node of one graph marks the same node in the other graphs, and its words in the sentence',
    litHere === '它' && /^\(s2x \/ 它-011 它们-012 \| \(s2x \/ 它-01 \| \(s2x \/ 它们-01$/.test(sameNode), `${litHere} · ${sameNode}`);
  const boxes = await page.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); const o = (q) => getComputedStyle(document.querySelector(q)).overflowY; return [r('.md-upper').bottom <= r('.md-lower').top + 1, o('.md-lower'), o('.md-cols .md-text'), getComputedStyle(document.querySelector('.md-main')).overflowY].join(); });
  check('the graphs above and the places to decide below scroll each by themselves', boxes === 'true,auto,auto,hidden', boxes);
  // the bar between them is dragged to give one more room; a place pointed at in the graph is found below
  const upperH = () => page.evaluate(() => Math.round(document.querySelector('.md-upper').getBoundingClientRect().height));
  const h0 = await upperH();
  const bar = await (await page.$('.md-divider')).boundingBox();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + 4);
  await page.mouse.down();
  await page.mouse.move(bar.x + bar.width / 2, bar.y + 4 - 120, { steps: 4 });
  await page.mouse.up();
  const h1 = await upperH();
  await page.dblclick('.md-divider');
  check('the bar between the graphs and the choices is dragged to change how high each is; a double click puts it back',
    h0 - h1 > 80 && h0 - h1 < 135 && Math.abs((await upperH()) - h0) < 3, `${h0} → ${h1}`);
  await page.hover('.md-new-version .md-text .ad-open');
  check('pointing at a place not decided in the new version marks its card below',
    (await page.$$eval('.md-change.at', (e) => e.map((x) => x.dataset.kind).join())) === 'concept');
  // the whole document: the text above, every document-level relation below, differences decided there
  await page.click('.md-whole');
  await page.waitForSelector('.md-main.whole .fx-article .fx-art-row');
  const panes = await page.$$eval('.md-doc-rels .fx-rel-group', (e) => e.map((g) => `${g.dataset.group}:${g.querySelectorAll('.fx-rel').length}:${g.querySelectorAll('.md-rel-diff:not(.closed)').length}`));
  await page.hover('.md-rel-diff .fx-end[data-var="s1x"]');
  const litDoc = await page.$$eval('.fx-article .fx-tok.on', (e) => e.map((x) => `${x.closest('.fx-sentence').dataset.s}:${x.textContent}`).join());
  check('the whole document: the text above; below, every sentence\'s temporal, coreference and modal relations in a pane each, the place that differs among them with both readings; pointing at it marks its words in the text',
    (await page.$$eval('.fx-article .fx-art-row', (e) => e.length)) === 3 && panes.length === 3 && panes.some((x) => /^coref:\d+:1$/.test(x)) && panes.filter((x) => /:0$/.test(x)).length === 2
      && (await page.$$eval('.md-rel-diff .md-pick', (e) => e.map((x) => x.textContent).join())) === ':same-event1,:subset-of2,💬 用自己的话…' && /s1x「玳」[\s\S]*s2x「它」/.test(await page.textContent('.md-rel-diff .md-rel-ends'))
      && /1:玳/.test(litDoc) && /还有 1 处没定/.test(await page.textContent('.md-whole-left')), `${panes.join(' | ')} · ${litDoc}`);
  await page.click('.fx-article .fx-art-num >> nth=1');
  await page.waitForSelector('.md-main .md-cols');
  check('a sentence\'s number in the whole text goes back to that sentence', /第 2 句/.test(await page.textContent('.md-main .fx-title')) && !(await page.$('.md-main.whole')));
  check('while a change is open, merging waits', await page.evaluate(() => document.querySelector('.md-merge').disabled)
    && /还有 1 句/.test(await page.getAttribute('.md-merge', 'title')) && /还有 1 处没定/.test(await page.textContent('.md-result')));
  await page.click('.md-ask');
  await page.waitForSelector('.md-remark-list li', { timeout: 60000 });
  await settled();
  const remark = await page.textContent('.md-remarks');
  check('a model goes through the differences and says which it prefers, and why; it was given both annotations and the list',
    /倾向 alice/.test(remark) && /A 符合规范/.test(remark) && /### Annotation A[\s\S]*### Annotation B[\s\S]*1\. concept/.test(calls.compared?.[0] || ''), remark);

  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // ---- 5. deciding and merging
  console.log('\n5. deciding each change, and merging');
  const merged2 = () => page.evaluate(async () => { const { py } = await import('./js/infra/py.js'); const g = await py('graph', { i: 1 }); return `${g.penman}\n${g.document}`; });
  await page.click('.md-change[data-kind="concept"] .md-accept');
  await page.waitForFunction(() => !document.querySelector('.md-change:not(.closed)') && document.querySelector('.md-away'), null, { timeout: 60000 });
  await settled();
  const marks2 = await page.$$eval('.md-main .md-text [class^="ad-"]', (e) => e.map((x) => `${x.className}:${x.textContent}`));
  check('a reading taken is in the new version, and its place is decided: blue for what was taken, grey for what was not; the other place is still amber',
    /\(s2x \/ 它们-01/.test(await merged2()) && /:same-event/.test(await merged2()) && /还有 1 处没定/.test(await page.textContent('.md-doc-left'))
      && marks2.includes('ad-sug:它们-01') && marks2.includes('ad-not:它-01') && marks2.length === 2
      && /已定、没有用 alice 的写法（1）/.test(await page.textContent('.md-away summary'))
      && /^1$/.test(await page.textContent('.md-list .md-left-n')), marks2.join(' | '));
  // the document level is decided in the whole document
  await page.click('.md-whole');
  await page.waitForSelector('.md-rel-diff .md-refuse');
  await page.click('.md-rel-diff .md-refuse');
  await page.waitForSelector('.md-rel-diff.closed');
  await page.waitForFunction(() => !document.querySelector('.md-merge').disabled);
  check('a place decided for the reading the version already has changes nothing and is shown as decided, that reading marked; with nothing open the sentence is done, and merging is offered',
    /已定成亮着的那种写法/.test(await page.textContent('.md-rel-diff.closed')) && /^:same-event1$/.test(await page.textContent('.md-rel-diff.closed .md-pick.chosen')) && /:same-event/.test(await merged2())
      && (await page.getAttribute('.md-list .fx-sentences li >> nth=1', 'class')) === 'made' && /都定了/.test(await page.textContent('.md-whole-left')));
  await page.click('.md-rel-diff.closed .md-reopen');
  await page.waitForFunction(() => document.querySelectorAll('.md-rel-diff:not(.closed)').length === 1 && document.querySelector('.md-merge').disabled);
  check('a decision can be taken back: the difference is open again, and merging waits again', true);
  await page.click('.md-rel-diff .md-own');
  await page.fill('.md-own-text', '这里按事件的 aspect 来定');
  const asked = calls.globalChange || 0;
  await page.press('.md-own-text', 'Enter');
  await page.waitForSelector('.md-own-apply', { timeout: 60000 });
  check('or decided in the moderator\'s own words: a model, told the place and what each annotator has, proposes the change',
    calls.globalChange === asked + 1 && calls.globalHere[calls.globalHere.length - 1] === 2 && /aspect 改成 activity/.test(await page.textContent('.md-own-proposal'))
      && (await page.$$eval('.md-own-proposal .change-op', (e) => e.length)) === 2, await page.textContent('.md-own-proposal'));
  await page.click('.md-own-apply');
  await page.waitForFunction(() => /自己定的/.test(document.querySelector('.md-rel-diff.closed')?.textContent || '') && !document.querySelector('.md-merge').disabled, null, { timeout: 60000 });
  await settled();
  await page.click('.fx-article .fx-art-num >> nth=1');
  await page.waitForSelector('.md-main .md-cols');
  await page.waitForSelector('.md-change.closed');
  const ownDone = await page.$$eval('.md-change.closed', (e) => e.map((x) => `${x.dataset.kind}:${/自己定的/.test(x.textContent)}`));
  check('applied, it is in the merged version; the difference is decided, and so is what the moderator\'s own change now has differently from the other',
    /:aspect activity/.test(await merged2()) && /测试/.test(await merged2()) && !(await page.$('.md-own-box')) && !(await page.$('.md-change:not(.closed)'))
      && ownDone.includes('attribute:true') && ownDone.includes('node:true') && /在全文里看/.test(await page.textContent('.md-doc-left')), ownDone.join(' '));
  // the sentence started over: what was decided in it goes (asked first)
  page.once('dialog', (d) => d.accept());
  await page.click('.md-restart');
  await page.waitForFunction(() => document.querySelectorAll('.md-change:not(.closed)').length === 1 && !document.querySelector('.md-change.closed') && !document.querySelector('.md-away') && /还有 1 处/.test(document.querySelector('.md-doc-left')?.textContent || ''), null, { timeout: 60000 });
  await settled();
  check('a sentence can be started over: it is as it was at the start, with every place open again',
    /\(s2x \/ 它-01/.test(await merged2()) && /:same-event/.test(await merged2()) && !/测试/.test(await merged2()) && (await changeRows()).length === 1);
  await page.click('.md-change .md-accept');
  await page.waitForFunction(() => !document.querySelector('.md-change:not(.closed)') && document.querySelector('.md-away'), null, { timeout: 60000 });
  await settled();
  check('after starting over, a reading is taken again by its button',
    /\(s2x \/ 它们-01/.test(await merged2()) && /已定、没有用 alice 的写法（1）/.test(await page.textContent('.md-away summary')));
  page.once('dialog', (d) => d.accept());
  await page.click('.md-restart');
  await page.waitForFunction(() => document.querySelectorAll('.md-change:not(.closed)').length === 1 && !document.querySelector('.md-away') && /还有 1 处/.test(document.querySelector('.md-doc-left')?.textContent || ''), null, { timeout: 60000 });
  await settled();
  // ---- a model adjudicates the sentence, stage by stage, and reviews it
  console.log('\n   a model adjudicates');
  const before = (calls.adjudicated || []).length;
  await page.click('.md-auto');
  await page.waitForSelector('.md-review .md-point', { timeout: 120000 });
  await settled();
  const stages = (calls.adjudicated || []).slice(before).map((c) => `${c.stage}:${c.n}`).join(' ');
  check('a model decides the sentence in stages, one call a stage, only the stages that have something to decide: first the concepts, last the document level',
    stages === 'concept:1 document:1', stages);
  const asked1 = (calls.adjudicated || [])[before]?.input || '';
  check('it is given the version being made, every annotator\'s own annotation, and the places with each reading and whose it is: none is the base',
    /### The version being made[\s\S]*### alice's annotation[\s\S]*### bob's annotation[\s\S]*1\. \[concept\][^\n]*\n\s+- alice: 它-01\n\s+- bob: 它们-01/.test(asked1) && !/started as|- current:/.test(asked1), asked1.slice(-400));
  const logRows = await page.$$eval('.md-log tbody tr', (r) => r.map((x) => [...x.querySelectorAll('td')].map((c) => c.textContent).join(' | ')));
  check('what it took from the other annotator is in the merged version, what it kept stays; each decision is listed with its reason',
    /\(s2x \/ 它们-01/.test(await merged2()) && /:same-event/.test(await merged2()) && logRows.length === 2
      && /^① 概念 \|.*\| bob: 它们-01 \| 测试：concept$/.test(logRows[0]) && /^⑤ 文档级关系 \|.*\| alice: :same-event \| 测试：document$/.test(logRows[1]), logRows.join(' ## '));
  check('nothing is left to decide: the place it kept is closed as decided by the model, and merging is offered',
    (await changeRows()).length === 0 && /在全文里看/.test(await page.textContent('.md-doc-left')) && !(await page.evaluate(() => document.querySelector('.md-merge').disabled)));
  const picker = await page.evaluate(async () => {
    const { currentChoice } = await import('./js/services/models/index.js');
    const sel = document.getElementById('model-pick');
    return `${sel.dataset.role}:${sel.value === currentChoice('generate').id}:${[...sel.options].some((o) => o.value === 'astra63')}`;
  });
  check('the model menu of the toolbar is, in this mode, the model that adjudicates (the role its skills ask), and offers GPT-6.3 Astra', picker === 'generate:true:true', picker);
  // the reason is read at the place itself, and pointing at the place shows it in the graphs above
  await page.click('.md-away > summary');
  await page.hover('.md-away .md-was');
  const whyHere = await page.textContent('.md-away .md-was .md-model-why');
  const litAbove = await page.$$eval('.md-cols .md-col', (e) => e.map((x) => x.querySelector('.md-line.lit')?.textContent.trim() || '').join(' | '));
  check('why the model decided a place so is written at that place, not only in the table; pointing at the place marks it in every graph above',
    /的理由：测试：concept$/.test(whyHere) && /^\(s2x \/ [^|]*\| \(s2x \/ 它-01 \| \(s2x \/ 它们-01$/.test(litAbove) && !!(await page.$('.md-log')), `${whyHere} · ${litAbove}`);
  await page.click('.md-to-whole');
  await page.waitForSelector('.md-rel-diff.closed .md-model-why');
  check('so is the reason for a place of the document level, in the whole document',
    /的理由：测试：document$/.test(await page.textContent('.md-rel-diff.closed .md-model-why')) && /模型定的/.test(await page.textContent('.md-rel-diff.closed')));
  await page.click('.fx-article .fx-art-num >> nth=1');
  await page.waitForSelector('.md-main .md-cols');
  check('then it read the sentence once more and pointed out a place that may still be wrong; the list of sentences marks it',
    (calls.reviewed || []).length >= 1 && /测试：这里的 aspect 可能不对/.test(await page.textContent('.md-review .md-point')) && /建议：state/.test(await page.textContent('.md-review .md-point'))
      && !!(await page.$('.md-list .md-flag')), await page.textContent('.md-review'));
  await page.click('.md-review-again');
  await page.waitForFunction(() => /已审 2 轮/.test(document.querySelector('.md-review')?.textContent || ''), null, { timeout: 60000 });
  check('it can be reviewed again: a later round is told what was pointed out before, and adds only what is new',
    /round 1: s2x: 测试/.test(calls.reviewed[calls.reviewed.length - 1]) && (await page.$$eval('.md-review .md-point', (e) => e.length)) === 1);
  await page.click('.md-review .md-dismiss');
  await page.waitForFunction(() => !document.querySelector('.md-list .md-flag'));
  check('a place the moderator looked at is put aside', /看过了/.test(await page.textContent('.md-review .md-point.closed')));
  // (the sentence is started over for what follows: what was decided in it goes)
  page.once('dialog', (d) => d.accept());
  await page.click('.md-restart');
  await page.waitForFunction(() => document.querySelectorAll('.md-change:not(.closed)').length === 1 && !document.querySelector('.md-away') && /还有 1 处/.test(document.querySelector('.md-doc-left')?.textContent || ''), null, { timeout: 60000 });
  await settled();
  check('started over, the model\'s decisions and its review go with the rest', !(await page.$('.md-log')) && !(await page.$('.md-review .md-point')));
  await page.click('.md-result .md-edit');
  await settled();
  await page.waitForSelector('.fx-graph > summary');
  if (!(await page.evaluate(() => document.querySelector('.fx-graph').open))) await page.click('.fx-graph > summary');
  await page.waitForSelector('.fx-graph .graph-svg [data-var="s2x"] .g-concept.editable');
  await page.click('.fx-graph .graph-svg [data-var="s2x"] .g-concept.editable');
  await page.fill('.fx-pop-input', '吃-01');
  await page.press('.fx-pop-input', 'Enter');
  await settled();
  await mode('moderate');
  await page.waitForSelector('.md-result');
  await page.waitForSelector('.md-change.closed');
  const afterEdit = await changeRows();
  const byHand = await page.textContent('.md-change.closed');
  check('or the sentence is changed by hand in the expert mode: the merged version says so; what was changed is the moderator\'s decision, the rest is still to decide',
    /已改过/.test(await page.textContent('.md-main header')) && /吃-01/.test(await merged2()) && /概念/.test(byHand) && /吃-01[\s\S]*它们-012/.test(byHand) && /自己定的/.test(byHand)
      && afterEdit.length === 0 && /还有 1 处/.test(await page.textContent('.md-doc-left')), `${byHand} ## ${afterEdit.join(' ## ')}`);
  await page.click('.md-to-whole');
  await page.waitForSelector('.md-rel-diff .md-refuse');
  await page.click('.md-rel-diff .md-refuse');
  await page.waitForFunction(() => !document.querySelector('.md-merge').disabled && document.querySelector('.md-rel-diff.closed'));
  check('everything decided, the sentence is done and the merge is offered',
    (await page.getAttribute('.md-list .fx-sentences li >> nth=1', 'class')) === 'made' && /已定 3\/3 句/.test(await page.textContent('.md-list .fx-progress')));
  await page.click('.md-merge');
  await page.waitForSelector('#modal .md-merge-go');
  await page.click('#modal .md-merge-go');
  await page.waitForSelector('#modal .gh-done a', { timeout: 30000 });
  const merged = await page.textContent('#modal .gh-done');
  const main = hub.repos['acme/corpus'].branches.main['docs/turtle.umr'] || '';
  const mergePull = hub.pulls[2];
  check('the merged version is on the base branch, through a branch adjudicate/… and a pull request of its own',
    /已合并：pull request #3/.test(merged) && mergePull?.merged && /^adjudicate\/docs-turtle-\d{8}-\d{6}$/.test(mergePull.branch)
      && /\(s2x \/ 吃-01/.test(main) && /\(s1x \/ 玳-01/.test(main) && /\(s3x \/ 海-01/.test(main) && /:same-event/.test(main), `${merged} · ${mergePull?.branch}`);
  check('its description says what was compared, the agreement, and how the sentences that differ were decided',
    /alice: #1/.test(mergePull.body) && /bob: #2/.test(mergePull.body) && /AnCast\+\+ F/.test(mergePull.body) && /\| alice · bob \| \d+\.\d \| 100\.0 \|/.test(mergePull.body)
      && /identical in all annotations: 2 sentences/.test(mergePull.body) && /decided place by place \(no annotation was taken as a whole\): 2/.test(mergePull.body) && !/\bbase alice\b/.test(mergePull.body)
      && /places decided for the reading the version already had: 1/.test(mergePull.body) && /decided in the adjudicator's own words: 1/.test(mergePull.body), mergePull.body);
  check('the annotators\' pull requests are closed, each with a note that names the merge',
    hub.pulls[0].state === 'closed' && hub.pulls[1].state === 'closed' && !hub.pulls[0].merged
      && hub.comments.length === 2 && hub.comments.every((c) => /#3/.test(c.body)), JSON.stringify(hub.comments));
  await page.click('#modal-close');

  // a base branch the repository does not have is made, from the default branch
  await mode('manual');
  await page.click('#btn-github');
  await page.click('#menu-github [data-github="submit"]');
  await page.waitForSelector('#modal .gh-submit-go');
  await page.fill('#modal .gh-branch', 'adjudicated');
  await page.click('#modal .gh-submit-go');
  await page.waitForSelector('#modal .gh-done a', { timeout: 30000 });
  const made = await page.textContent('#modal .gh-done');
  check('a base branch that does not exist is made from the default branch, and the pull request goes to it',
    /没有分支 adjudicated/.test(made) && hub.repos['acme/corpus'].branches.adjudicated?.['README.md'] === '# corpus\n'
      && hub.pulls[hub.pulls.length - 1].base === 'adjudicated' && hub.pulls[hub.pulls.length - 1].branch === 'annotate/mona/adjudicated/docs-turtle', made);
  await page.click('#modal-close');
  await page.evaluate(() => {             // back to the branch the moderation is of
    const all = JSON.parse(localStorage.getItem('skillparse_github_docs'));
    all['turtle.moderated'].base = 'main';
    localStorage.setItem('skillparse_github_docs', JSON.stringify(all));
  });
  await mode('moderate');

  // the page loaded again: what was fetched and decided is still there
  await page.waitForTimeout(2500);        // the work is kept a moment after the last change
  await page.reload();
  await page.waitForSelector('#modal .restore-yes', { timeout: 180000 }).catch(async (e) => {
    console.log('      status:', await page.textContent('#status'), '· doc:', await page.evaluate(() => document.getElementById('doc').value), '· focus:', (await page.textContent('#focus')).slice(0, 300));
    throw e;
  });
  await page.click('#modal .restore-yes');
  await page.waitForSelector('.md-main .md-cols', { timeout: 120000 });
  await page.waitForFunction(() => !/…/.test(document.querySelector('.md-list .fx-progress span')?.textContent || '…'), null, { timeout: 60000 });
  const again = await page.$$eval('.md-list .fx-sentences li', (e) => e.map((x) => x.className).join());
  check('after a reload the moderation is as it was left: its base, what was decided, and the merge',
    again === 'seen,made,seen' && /pull request #3/.test(await page.textContent('.md-merged')) && (await page.$$eval('.md-change.closed', (e) => e.length)) === 1 && /在全文里看/.test(await page.textContent('.md-doc-left')), again);

  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
