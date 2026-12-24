/**
 * index.html, the documents of a browser: the site ships none.
 *
 *   1. A browser that never used the page starts with no document: the page says how to add one,
 *      and nothing breaks (the procedure can be picked, the modes switched).
 *   2. A text being imported has its language found (Uzbek, Chinese, English) and shown large; the
 *      person confirms it or picks another; the document opens with that language's procedure.
 *   3. In expert mode an event's modal strength is changed in the sentence's modal relations:
 *      what changes is the event's `modstr` attribute (the line is written from it).
 *   4. A document is deleted, with what was kept for it; after the last one the page is empty
 *      again, and stays so when it is loaded again.
 *
 * No model is called; Pyodide comes from the CDN. The test server gives this browser the site as
 * it is shipped (cookie plain=1), without the samples the other tests start with.
 * Run: npm run test:browser -- documents-test.js
 */
const { launchBrowser } = require('./_browser');
const BASE = process.env.BASE || 'http://localhost:8899';

let pass = 0, fail = 0;
const check = (label, ok, extra = '') => {
  (ok ? pass++ : fail++);
  console.log(`  ${ok ? '✓' : '✖'} ${label}${extra ? '\n      ' + extra : ''}`);
};

const UZ = 'Toshbaqa dengizda yashaydi va u juda katta .\nBu hayvon uchun suv kerak .';

(async () => {
  const proxy = process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`, '--proxy-bypass-list=localhost;127.0.0.1'] : [];
  const browser = await launchBrowser({ args: proxy });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: 'zh-CN' });
  await ctx.addCookies([{ name: 'plain', value: '1', url: BASE }]);
  await ctx.addInitScript(() => localStorage.setItem('skillparse_lang', 'zh'));
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  const sample = await (await fetch(`${BASE}/test/python/fixtures/landslide.umr`)).text();
  const started = () => page.waitForFunction(() => document.body.classList.contains('booted'), null, { timeout: 180000 });
  const open = (name) => page.waitForFunction((n) => document.getElementById('doc').value === n
    && /就绪|载入了已有标注/.test(document.getElementById('status').textContent), name, { timeout: 60000 });
  const docs = () => page.$$eval('#doc option', (o) => o.map((x) => x.value).filter(Boolean));
  const py = (method, args) => page.evaluate(async ([m, a]) => (await import('./js/infra/py.js')).py(m, a), [method, args]);

  // 1. no document
  await page.goto(`${BASE}/index.html`);
  await started();
  await page.waitForSelector('#empty-state .empty-card');
  check('a browser that never used the page has no document: the site ships none', (await docs()).length === 0 && (await py('docs', {})).length === 0, (await docs()).join());
  check('the page says how to add one, in place of the panes',
    await page.evaluate(() => !document.getElementById('empty-state').hidden && getComputedStyle(document.getElementById('pane-work')).display === 'none'
      && !!document.querySelector('.empty-import') && document.getElementById('btn-delete-doc').disabled && document.getElementById('doc').disabled));
  await page.selectOption('#skillset', 'web-en');
  await page.click('#mode-switch button[data-mode="expert"]');
  await page.click('#mode-switch button[data-mode="manual"]');
  check('with no document the procedure can be picked and the modes switched', errs.length === 0, errs.slice(0, 3).join('\n      '));

  // 2. the language of a text is found, shown, confirmed
  await page.click('.empty-import');
  await page.waitForSelector('#modal .lang-confirm');
  check('before there is a text no language is picked', await page.$$eval('#modal .lang-pick[aria-pressed="true"]', (b) => b.length) === 0);
  await page.fill('#modal textarea', UZ);
  await page.waitForSelector('#modal .lang-pick[data-lang="uz"][aria-pressed="true"]');
  const said = await page.evaluate(() => ({ found: document.querySelector('#modal .lang-found').textContent, flow: document.querySelector('#modal .lang-flow').textContent,
    go: document.querySelector('#modal .import-go').textContent, border: getComputedStyle(document.querySelector('#modal .lang-confirm')).borderTopWidth }));
  check('an Uzbek text is found to be Uzbek: said large, with the procedure it will open with, and on the button',
    /O'zbekcha/.test(said.found) && /确认/.test(said.found) && /「.+」/.test(said.flow) && /O'zbekcha/.test(said.go) && said.border === '2px', JSON.stringify(said));
  await page.fill('#modal textarea', '玳瑁是海龟。');
  await page.waitForSelector('#modal .lang-pick[data-lang="zh"][aria-pressed="true"]');
  check('another text, another language', true);
  await page.click('#modal .lang-pick[data-lang="en"]');
  await page.fill('#modal textarea', UZ);
  await page.waitForTimeout(900);
  check('a language the person picked stays, whatever is found afterwards',
    await page.$eval('#modal .lang-pick[aria-pressed="true"]', (b) => b.dataset.lang) === 'en' && /你选的是 English/.test(await page.textContent('#modal .lang-found')));
  await page.click('#modal .lang-pick[data-lang="uz"]');
  await page.fill('#modal input[type=text]', 'toshbaqa');
  await page.check('#modal input[value="txt-lines"]');
  await page.click('#modal .import-go');
  await open('toshbaqa');
  check('imported, the document opens with the procedure of its language, and the empty page is gone',
    await page.evaluate(() => document.getElementById('skillset').value === 'web-uz' && document.getElementById('empty-state').hidden
      && getComputedStyle(document.getElementById('pane-work')).display !== 'none' && /uz, 2/.test(document.getElementById('doc').selectedOptions[0].textContent)),
    await page.evaluate(() => document.getElementById('skillset').value + ' ' + document.getElementById('doc').selectedOptions[0]?.textContent));

  // 3. modal strength, changed where it is shown
  await page.click('#btn-import');
  await page.fill('#modal textarea', sample);
  await page.waitForSelector('#modal .lang-pick[data-lang="en"][aria-pressed="true"]');
  await page.fill('#modal input[type=text]', 'landslide');
  await page.check('#modal input[value="umr-load"]');
  await page.click('#modal .import-go');
  await open('landslide');
  await page.click('#mode-switch button[data-mode="expert"]');
  await page.waitForSelector('.fx-main .fx-rel[data-group="modal"]');
  const before = await py('graph', { i: 0 });
  const event = before.nodes.find((n) => !before.doc.some((r) => r.group === 'modal' && r.b === n.var) && n.concept !== 'name').var;
  await py('apply_changes', { name: 'global_change', i: 0, changes: [{ op: 'set_attribute', var: event, attribute: 'modstr', value: 'full-affirmative' }] });
  await page.evaluate(async () => { const s = await import('./js/state/session.js'); s.changed(); await s.refresh(); });
  const row = `.fx-main .fx-rel[data-group="modal"][data-a="author"][data-b="${event}"]`;
  await page.waitForSelector(`${row} select.fx-rel-label`);
  check('a strength written from the event’s modstr has a menu and a delete button, like any relation',
    await page.$eval(row, (e) => e.querySelector('select.fx-rel-label').value === 'full-affirmative' && !!e.querySelector('.fx-rel-del') && /modstr/.test(e.querySelector('.fx-from-event').textContent)));
  await page.locator(`${row} select.fx-rel-label`).selectOption('neutral-negative');
  await page.waitForFunction((r) => document.querySelector(`${r} select.fx-rel-label`)?.value === 'neutral-negative', row);
  const after = await py('graph', { i: 0 });
  check('changed there, it is the event’s attribute that changed, and the document level follows',
    after.document.includes(`(author :neutral-negative ${event})`) && !after.document.includes(`(author :full-affirmative ${event})`)
      && after.doc.find((r) => r.group === 'modal' && r.b === event && r.a === 'author').origin == null, after.document);
  await page.click(`${row} .fx-rel-del`);
  await page.waitForFunction((r) => !document.querySelector(r), row);
  check('deleted there, the attribute is gone', !(await py('graph', { i: 0 })).document.includes(` ${event})`));

  // 4. documents are deleted
  await page.click('#mode-switch button[data-mode="manual"]');
  await page.click('#btn-delete-doc');
  await open('toshbaqa');
  check('a deleted document is gone, and another opens in its place', (await docs()).join() === 'toshbaqa' && (await py('docs', {})).length === 1, (await docs()).join());
  await page.click('#btn-delete-doc');
  await page.waitForSelector('#empty-state .empty-card');
  check('after the last one the page is empty again', (await docs()).length === 0 && await page.evaluate(() => !document.getElementById('empty-state').hidden));
  await page.reload();
  await started();
  await page.waitForSelector('#empty-state .empty-card');
  check('and stays so when the page is loaded again: nothing of the documents was kept', (await docs()).length === 0 && (await py('docs', {})).length === 0);

  check('no console errors', errs.length === 0, errs.slice(0, 5).join('\n      '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
