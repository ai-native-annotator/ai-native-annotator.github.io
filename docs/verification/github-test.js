/**
 * index.html with GitHub (js/services/github.js, js/components/github-ui.js, js/modes/moderate): annotation as
 * pull requests, adjudication as a merge.
 *
 *   1. The token is a setting. An annotator opens a .txt file of a repository, annotates it and
 *      submits: a branch annotate/<login>/<file> with the .umr, and a pull request to the base branch.
 *   2. A second annotator, without write access, does the same through a fork; submitting again
 *      updates the same pull request.
 *   3. The adjudicator names the repository only: its annotation pull requests are listed by file,
 *      each with a tick, and the page compares them with AnCast++ (sentence,
 *      modal, temporal, coreference and comprehensive F; identical sentences); sentences everybody
 *      agrees on are taken as they are.
 *   4. A sentence that differs shows each annotation in a column of its own (which folds), the
 *      suggested annotation, and the points where they differ, each explained and coloured where
 *      it is written; a model decides every point, and its decisions are in the suggested
 *      annotation at once, each point in the colour of the way it was settled.
 *   5. The adjudicator takes another reading, changes the suggested annotation by hand or in the
 *      chat as in the expert mode, takes a whole sentence from one annotator, keeps the rest as
 *      it is, looks at the final document, and merges: a branch adjudicate/…, a pull request that
 *      says what was compared and decided, merged into the base branch; the annotators' pull
 *      requests are closed.
 *   6. Three annotations read from files of this computer: a point settled as the majority has
 *      it, and one as the minority has it.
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
  await page.click('.fx-sentences li >> nth=1');
  await page.waitForSelector('.fx-rel');
  await page.locator('.fx-rel-group:has(.fx-rel-name:text-is("共指")) .fx-rel').first().locator('select.fx-rel-label').selectOption('subset-of');
  await settled();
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
    heads === '|句级图|情态|时间|共指|综合|完全一致的句子|这一句的 F' && table.length === 1 && cells[0] === 'alice · bob' && cells.slice(1, 6).every((c) => /^\d+\.\d$/.test(c))
      && Number(cells[1]) < 100 && Number(cells[1]) > 50 && cells[2] === '100.0' && Number(cells[4]) < 100 && Number(cells[5]) < 100 && cells[6] === '2/3', `${heads} || ${table.join(' || ')}`);
  await page.waitForSelector('.md-list .md-left-n');
  const list = await page.$$eval('.md-list .fx-sentences li', (e) => e.map((x) => `${x.className}:${x.textContent}`));
  check('sentences everybody agrees on are done; the one that differs is open, with how many points it has to decide',
    /^seen:✓1/.test(list[0]) && /^new:○2.*2$/.test(list[1]) && /^seen:✓3/.test(list[2]), list.join(' || '));
  check('the page opens on the first sentence that differs, in a document of its own',
    /第 2 句/.test(await page.textContent('.md-main .fx-title')) && await page.evaluate(() => document.getElementById('doc').value === 'turtle.moderated'));
  check('the toolbar\'s model is the one that adjudicates: the strongest, unless another is picked',
    await page.evaluate(() => document.getElementById('model-pick').dataset.role === 'adjudicate' && document.getElementById('model-pick').value === 'fable'));

  // ---- 4. one sentence: every annotation in a column, the suggested annotation, the points
  console.log('\n4. a sentence that differs: the columns, the points, and a model\'s decisions');
  const cols = () => page.$$eval('.md-cols > .md-col', (e) => e.map((x) => `${x.classList.contains('md-draft') ? 'draft' : x.dataset.name}${x.classList.contains('folded') ? ':folded' : ''}`).join());
  const draft2 = () => page.evaluate(async () => { const { py } = await import('./js/infra/py.js'); const g = await py('graph', { i: 1 }); return `${g.penman}\n${g.document}`; });
  const cards = () => page.$$eval('.md-point', (e) => e.map((x) => `${x.className.replace('md-point ', '').replace(' pt-on', '')}|${x.querySelector('.md-kind').textContent}|`
    + `${[...x.querySelectorAll('.md-reading')].map((r) => `${r.querySelector('.md-who').textContent}=${r.querySelector('.md-what').textContent}${r.classList.contains('on') ? '✓' : ''}`).join(',')}|`
    + `${x.querySelector('.md-by')?.textContent || ''}|${x.querySelector('.md-why')?.textContent || ''}`));
  const waitCards = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000 }).then(settled);
  check('the annotations are in columns side by side, each under its annotator\'s name, then the suggested annotation; the merged version starts as the base\'s',
    (await cols()) === 'alice,bob,draft' && (await page.textContent('.md-annot[data-name="alice"] .md-base-badge')) === '蓝本' && (await page.inputValue('.md-base-all')) === 'alice'
      && /它们-01[\s\S]*:subset-of/.test(await page.textContent('.md-annot[data-name="bob"] .md-text')) && /\(s2x \/ 它-01/.test(await page.textContent('.md-draft .md-text'))
      && /alice 的原样/.test(await page.textContent('.md-draft header')), await cols());
  const open0 = await cards();
  check('the points of the sentence are explained beside them: what differs, where, and what each annotator has; the draft\'s reading is marked',
    open0.length === 2 && open0.some((c) => /^m-open\|概念\|alice=它-01✓,bob=它们-01\|/.test(c)) && open0.some((c) => /^m-open\|文档级关系的标签\|alice=:same-event✓,bob=:subset-of\|/.test(c)), open0.join(' ## '));
  const marked = (sel) => page.$$eval(`${sel} .pt`, (e) => e.map((x) => `${[...x.classList].filter((c) => /^(pt-|won|lost)/.test(c)).join('.')}:${x.textContent}`).join(' | '));
  check('each point is coloured where it is written, in every column and in the draft; a point still open is in the open colour',
    /pt-open.*:它-01/.test(await marked('.md-annot[data-name="alice"]')) && /pt-open.*:它们-01/.test(await marked('.md-annot[data-name="bob"]'))
      && /pt-open:它-01/.test(await marked('.md-draft')) && /pt-open:\(s1x :same-event s2x\)/.test(await marked('.md-draft')), `${await marked('.md-annot[data-name="bob"]')} || ${await marked('.md-draft')}`);
  await page.hover('.md-point[data-id^="concept|"]');
  check('pointing at a point shows it everywhere it is',
    (await page.$$eval('.pt.pt-on', (e) => e.map((x) => x.textContent).sort().join())) === '它-01,它-01,它们-01');
  check('the modes a point is settled in are listed, each in its colour, with how many points have it',
    (await page.$$eval('.md-list .md-legend .md-mode', (e) => e.map((x) => x.textContent).join())) === '从多数0,从少数0,择一0,两可0,另拟0,人工改定0,待定2');
  check('while a point is open, merging waits', await page.evaluate(() => document.querySelector('.md-merge').disabled)
    && /还有 1 句/.test(await page.getAttribute('.md-merge', 'title')) && /还有 2 处没定/.test(await page.textContent('.md-main .md-state')));
  await page.click('.md-annot[data-name="bob"] .md-fold');
  check('a column folds', (await cols()) === 'alice,bob:folded,draft');
  await page.click('.md-annot[data-name="bob"] .md-fold');

  await page.click('.md-ask');
  await waitCards(() => document.querySelectorAll('.md-point.m-open').length === 0 && document.querySelector('.md-point'));
  const decided = await cards();
  check('a model decides every point: whose reading the merged version takes, and why; it was given every annotation and the points',
    decided.some((c) => /^m-pick\|概念\|alice=它-01,bob=它们-01✓\|.* 定\|测试：按规范应取后者。$/.test(c))
      && decided.some((c) => /^m-either\|文档级关系的标签\|alice=:same-event✓,bob=:subset-of\|.* 定\|测试：两种都说得通。$/.test(c))
      && /### Annotator alice[\s\S]*### Annotator bob[\s\S]*1\. concept — .*: the draft has 它-01; alice has 它-01; bob has 它们-01/.test(calls.adjudicated?.[0] || ''), decided.join(' ## '));
  check('its decisions are in the suggested annotation at once, and each point is coloured by the way it was settled',
    /\(s2x \/ 它们-01/.test(await draft2()) && /:same-event/.test(await draft2()) && /pt-pick:它们-01/.test(await marked('.md-draft')) && /pt-either:\(s1x :same-event s2x\)/.test(await marked('.md-draft'))
      && /pt-pick\.lost:它-01/.test(await marked('.md-annot[data-name="alice"]')) && /pt-pick\.won:它们-01/.test(await marked('.md-annot[data-name="bob"]'))
      && /测试：这一句有 2 处分歧/.test(await page.textContent('.md-summary')) && /审定后的结果/.test(await page.textContent('.md-draft header')), `${await marked('.md-draft')} || ${await marked('.md-annot[data-name="alice"]')}`);
  await page.waitForFunction(() => !document.querySelector('.md-merge').disabled);
  check('with every point decided the sentence is done, and merging is offered',
    (await page.getAttribute('.md-list .fx-sentences li >> nth=1', 'class')) === 'made' && /已定 3\/3 句/.test(await page.textContent('.md-list .fx-progress'))
      && (await page.$$eval('.md-list .md-legend .md-mode', (e) => e.map((x) => x.textContent).join())) === '从多数0,从少数0,择一1,两可1,另拟0,人工改定0,待定0');

  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  // ---- 5. the adjudicator changes what the model suggested, and merges
  console.log('\n5. the adjudicator\'s own decisions, and merging');
  await page.click('.md-point[data-id^="concept|"] .md-take');
  await waitCards(() => /人工定/.test(document.querySelector('.md-point[data-id^="concept|"] .md-by')?.textContent || ''));
  check('another reading is taken with one click: the suggested annotation has it, and the point says a person decided',
    /\(s2x \/ 它-01/.test(await draft2()) && (await cards()).some((c) => /^m-pick\|概念\|alice=它-01✓,bob=它们-01\|人工定\|/.test(c)), (await cards()).join(' ## '));
  // by hand, exactly as in the expert mode: a click on the concept where the suggested annotation is written
  await page.click('.md-draft .md-text .fx-concept[data-var="s2x"]');
  await page.fill('.fx-pop-input', '吃-01');
  await page.press('.fx-pop-input', 'Enter');
  await waitCards(() => document.querySelector('.md-point.m-human'));
  const byHand = await cards();
  check('the suggested annotation is changed by hand as in the expert mode: a reading that is nobody\'s is the adjudicator\'s own, in its own colour',
    /\(s2x \/ 吃-01/.test(await draft2()) && byHand.some((c) => /^m-human\|概念\|alice=它-01,bob=它们-01,建议标注=吃-01✓\|人工定\|/.test(c)) && /pt-human:吃-01/.test(await marked('.md-draft')), byHand.join(' ## '));
  // or in words: the expert mode's chat, beside the points
  const asked = calls.globalChange || 0;
  await page.fill('.md-side .fx-say', '这里按事件的 aspect 来定');
  await page.press('.md-side .fx-say', 'Enter');
  await page.waitForSelector('.md-side .fx-apply', { timeout: 60000 });
  await page.waitForSelector('.md-draft .penman-preview [class^="mk-"]', { timeout: 30000 });
  check('or in the adjudicator\'s own words, in the expert mode\'s chat: the change proposed is drawn on the suggested annotation',
    calls.globalChange === asked + 1 && calls.globalHere[calls.globalHere.length - 1] === 2 && /aspect 改成 activity/.test(await page.textContent('.md-side .fx-proposal')));
  await page.click('.md-side .fx-apply');
  await waitCards(() => document.querySelectorAll('.md-point.m-human').length >= 2 && !document.querySelector('.md-draft .penman-preview'));
  const chatted = await cards();
  check('applied, it is in the merged version; what it made different from every annotator is the adjudicator\'s decision too, and nothing is left open',
    /:aspect activity/.test(await draft2()) && /测试/.test(await draft2()) && chatted.filter((c) => /^m-human\|/.test(c)).length >= 3 && !chatted.some((c) => /^m-open/.test(c)), chatted.join(' ## '));
  // the whole sentence from another annotator: what was decided in it goes (asked first)
  page.once('dialog', (d) => d.accept());
  await page.click('.md-annot[data-name="bob"] .md-use');
  await waitCards(() => document.querySelectorAll('.md-point.m-open').length === 2 && document.querySelectorAll('.md-point').length === 2 && document.querySelector('.md-annot[data-name="bob"] .md-base-badge'));
  const turned = await cards();
  check('a whole sentence can be taken from one annotator: the merged version has it, and its points are open again',
    /\(s2x \/ 它们-01/.test(await draft2()) && /:subset-of/.test(await draft2()) && !/测试/.test(await draft2())
      && turned.some((c) => /^m-open\|概念\|alice=它-01,bob=它们-01✓\|/.test(c)), turned.join(' ## '));
  await page.selectOption('.md-base-all', 'alice');
  await waitCards(() => document.querySelector('.md-annot[data-name="alice"] .md-base-badge'));
  check('the base of the document is chosen on the left: a sentence nothing was decided in starts again from it',
    /\(s2x \/ 它-01/.test(await draft2()) && /:same-event/.test(await draft2()) && (await cards()).every((c) => /^m-open/.test(c)));
  await page.click('.md-point[data-id^="concept|"] .md-take');
  await waitCards(() => document.querySelectorAll('.md-point.m-open').length === 1);
  await page.click('.md-keep-all');
  await waitCards(() => document.querySelectorAll('.md-point.m-open').length === 0);
  await page.waitForFunction(() => !document.querySelector('.md-merge').disabled);
  check('what is left can be kept as it is in one go: everything decided, the sentence is done and the merge is offered',
    (await cards()).every((c) => /^m-pick\|.*\|人工定\|/.test(c)) && /\(s2x \/ 它们-01/.test(await draft2()) && /:same-event/.test(await draft2())
      && (await page.getAttribute('.md-list .fx-sentences li >> nth=1', 'class')) === 'made', (await cards()).join(' ## '));
  await page.click('.md-whole');
  await page.waitForSelector('.md-final .md-final-row');
  const finalRows = await page.$$eval('.md-final-row', (e) => e.map((x) => `${x.querySelector('header').textContent}|${[...x.querySelectorAll('.pt')].map((m) => `${[...m.classList].find((c) => /^pt-/.test(c))}:${m.textContent}`).join(',')}`));
  check('the final document is every sentence of the merged version, each point in the colour of how it was settled',
    finalRows.length === 3 && /^第 1 句完全一致\|$/.test(finalRows[0]) && /^第 2 句蓝本 alice2 处已定\|pt-pick:它们-01,pt-pick:\(s1x :same-event s2x\)$/.test(finalRows[1])
      && !(await page.$('.md-side:visible')) && /择一2/.test(await page.textContent('.md-main .md-legend')), finalRows.join(' ## '));
  await page.click('.md-final-row[data-i="1"] .md-final-num');
  await page.waitForSelector('.md-main .md-cols');
  await page.click('.md-merge');
  await page.waitForSelector('#modal .md-merge-go');
  await page.click('#modal .md-merge-go');
  await page.waitForSelector('#modal .gh-done a', { timeout: 30000 });
  const merged = await page.textContent('#modal .gh-done');
  const main = hub.repos['acme/corpus'].branches.main['docs/turtle.umr'] || '';
  const mergePull = hub.pulls[2];
  check('the merged version is on the base branch, through a branch adjudicate/… and a pull request of its own',
    /已合并：pull request #3/.test(merged) && mergePull?.merged && /^adjudicate\/docs-turtle-\d{8}-\d{6}$/.test(mergePull.branch)
      && /\(s2x \/ 它们-01/.test(main) && /\(s1x \/ 玳-01/.test(main) && /\(s3x \/ 海-01/.test(main) && /:same-event/.test(main), `${merged} · ${mergePull?.branch}`);
  check('its description says what was compared, the agreement, how the points were settled and in whose favour',
    /alice: #1/.test(mergePull.body) && /bob: #2/.test(mergePull.body) && /AnCast\+\+ F/.test(mergePull.body) && /\| alice · bob \| \d+\.\d \| 100\.0 \|/.test(mergePull.body)
      && /identical in all annotations: 2 of 3 sentences/.test(mergePull.body) && /one reading picked where there was no majority: 2/.test(mergePull.body)
      && /the reading of alice at 1 points, bob at 1 points/.test(mergePull.body) && /0 points stand as a model decided them, 2 as the adjudicator did/.test(mergePull.body), mergePull.body);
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
  check('after a reload the adjudication is as it was left: its base, what was decided, and the merge',
    again === 'seen,made,seen' && /pull request #3/.test(await page.textContent('.md-merged')) && (await cards()).every((c) => /^m-pick\|.*\|人工定\|/.test(c)), `${again} · ${(await cards()).join(' ## ')}`);

  // ---- 6. more than two annotations, read from files of this computer
  console.log('\n6. three annotations from files: majority and minority');
  const alice = hub.repos['acme/corpus'].branches['annotate/alice/docs-turtle']['docs/turtle.umr'];
  const bob = hub.repos['bob/corpus'].branches['annotate/bob/docs-turtle']['docs/turtle.umr'];
  // carol has bob's concept in sentence 2, and a concept of her own in sentence 3
  const carol = alice.replace('(s2x / 它-01', '(s2x / 它们-01').replace('(s3x / 海-01', '(s3x / 海绵-01');
  await page.click('.md-leave button');
  await page.waitForSelector('.md-setup .md-files');
  const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text, 'utf8') });
  await page.setInputFiles('.md-setup .md-files', [file('turtle-alice.umr', alice), file('turtle-bob.umr', bob)]);
  await page.waitForFunction(() => document.querySelectorAll('.md-local-list li').length === 2);
  await page.setInputFiles('.md-setup .md-files', [file('turtle-carol.umr', carol)]);
  await page.waitForFunction(() => document.querySelectorAll('.md-local-list li').length === 3);
  check('several .umr files of this computer are picked, at once or a few at a time; each is an annotator, named after its file, and the document after what the names share',
    (await page.$$eval('.md-local-name', (e) => e.map((x) => x.value).join())) === 'turtle-alice,turtle-bob,turtle-carol' && (await page.inputValue('.md-local-doc')) === 'turtle'
      && /审定（3 份标注）/.test(await page.textContent('.md-start-local')));
  for (const [k, name] of ['alice', 'bob', 'carol'].entries()) { await page.fill(`.md-local-list li >> nth=${k} >> .md-local-name`, name); }
  await page.fill('.md-local-doc', 'turtle3');
  await page.click('.md-start-local');
  await page.waitForFunction(() => document.getElementById('doc').value === 'turtle3.moderated' && document.querySelector('.md-main .md-cols'), null, { timeout: 120000 });
  await settled();
  await page.waitForSelector('.md-list .md-left-n');
  check('they are compared like annotations of a repository: a column each, and a pair of annotators a row of the agreement',
    (await cols()) === 'alice,bob,carol,draft' && (await page.$$eval('.md-agreement tbody tr', (r) => r.map((x) => x.querySelector('td').textContent).join())) === 'alice · bob,alice · carol,bob · carol');
  const three = await cards();
  check('a point says what every annotator has there, alike readings together',
    three.some((c) => /^m-open\|概念\|bob · carol=它们-01,alice=它-01✓\|/.test(c)) && three.some((c) => /^m-open\|文档级关系的标签\|alice · carol=:same-event✓,bob=:subset-of\|/.test(c)), three.join(' ## '));
  const before = (calls.adjudicated || []).length;
  await page.click('.md-ask-all');
  await page.waitForFunction(() => !document.querySelector('.md-list .md-left-n') && !document.querySelector('.md-list .spinner'), null, { timeout: 120000 });
  await settled();
  const all3 = await cards();
  check('a model goes through every sentence that differs; where most annotators have the reading taken the point is the majority\'s',
    calls.adjudicated.length === before + 2 && all3.some((c) => /^m-majority\|概念\|bob · carol=它们-01✓,alice=它-01\|/.test(c)) && all3.some((c) => /^m-either\|文档级关系的标签\|/.test(c)), all3.join(' ## '));
  await page.click('.md-list .fx-sentences li >> nth=2');
  await waitCards(() => /第 3 句/.test(document.querySelector('.md-main .fx-title')?.textContent || '') && document.querySelector('.md-point'));
  const minority = await cards();
  check('and where it takes the reading of fewer, against the others, the point is the minority\'s, in another colour',
    minority.length === 1 && /^m-minority\|概念\|alice · bob=海-01,carol=海绵-01✓\|.* 定\|/.test(minority[0]) && /pt-minority:海绵-01/.test(await marked('.md-draft'))
      && /pt-minority\.lost:海-01/.test(await marked('.md-annot[data-name="alice"]')) && /pt-minority\.won:海绵-01/.test(await marked('.md-annot[data-name="carol"]'))
      && (await page.$$eval('.md-list .md-legend .md-mode', (e) => e.map((x) => x.textContent).join())) === '从多数1,从少数1,择一0,两可1,另拟0,人工改定0,待定0', minority.join(' ## '));
  await page.click('.md-merge');
  await page.waitForSelector('#modal .md-merge-go');
  check('annotations read from files have no repository: merging asks where the merged version goes',
    !!(await page.$('#modal .gh-repo')) && (await page.inputValue('#modal .gh-path')) === 'turtle3.umr' && !(await page.$('#modal .md-close-others')));
  await page.click('#modal-close');

  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
