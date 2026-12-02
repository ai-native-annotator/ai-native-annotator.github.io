/**
 * index.html, what the page keeps in this browser, and which views it draws.
 *
 *   1. What grows is in IndexedDB, not in localStorage (5 MB in all): a browser that used the page
 *      before that still has its edited skill files and its moderation in localStorage. When the
 *      page starts they are moved over, taken out of localStorage, and used: the edited skill
 *      file is the one the skills run with.
 *   2. They are still there after the page is loaded again.
 *   3. Only the mode on screen is drawn: a page that opens in expert mode has not drawn the four
 *      panes of Raw mode, and draws them when Raw mode is switched to.
 *
 * No model is called; Pyodide comes from the CDN.
 * Run: npm run test:browser -- storage-test.js
 */
const { launchBrowser } = require('./_browser');
const BASE = process.env.BASE || 'http://localhost:8899';

let pass = 0, fail = 0;
const check = (label, ok, extra = '') => {
  (ok ? pass++ : fail++);
  console.log(`  ${ok ? '✓' : '✖'} ${label}${extra ? '\n      ' + extra : ''}`);
};

const SKILL = 'skills/zh/predicate/skill.md';
const MARK = '<!-- an edit kept by an earlier version of the page -->';

/** The page's `kept` store, read straight from IndexedDB: {name: value}. */
const keptInBrowser = (page) => page.evaluate(() => new Promise((resolve) => {
  const open = indexedDB.open('skillparse-kept');
  open.onerror = () => resolve({});
  open.onsuccess = () => {
    const store = open.result.transaction('kept').objectStore('kept');
    const names = store.getAllKeys();
    const values = store.getAll();
    values.onsuccess = () => resolve(Object.fromEntries(names.result.map((name, k) => [name, values.result[k]])));
    values.onerror = () => resolve({});
  };
}));

const ready = (page) => page.waitForFunction(() => /就绪/.test(document.getElementById('status').textContent), null, { timeout: 180000 });

(async () => {
  const proxy = process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`, '--proxy-bypass-list=localhost;127.0.0.1'] : [];
  const browser = await launchBrowser({ args: proxy });
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: 'zh-CN' });
  const original = await (await fetch(`${BASE}/data/skillparse/skills/zh/predicate/skill.md`)).text();
  // the browser as an earlier version of the page left it (written once, not on every load)
  await ctx.addInitScript(({ path, content }) => {
    localStorage.setItem('skillparse_lang', 'zh');
    if (localStorage.getItem('seeded')) return;
    localStorage.setItem('seeded', '1');
    localStorage.setItem('skillparse_files:web-zh', JSON.stringify({ [path]: [{ at: '2026-01-01T00:00:00.000Z', content, note: 'old', source: 'manual' }] }));
    localStorage.setItem('skillparse_moderation', JSON.stringify({
      'old.moderated': { src: { owner: 'o', repo: 'r', base: 'main', path: 'old.umr' }, annotators: [], taken: { 0: { from: 'ann' } }, remarks: {}, pair: null, merged: null },
    }));
  }, { path: SKILL, content: `${original}\n${MARK}\n` });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

  // 1. what was in localStorage is moved to IndexedDB, and used
  await page.goto(`${BASE}/index.html?skills=web-zh`);
  await ready(page);
  const kept = await keptInBrowser(page);
  check('the edited skill files are in IndexedDB', kept['files:web-zh']?.[SKILL]?.[0]?.content.includes(MARK), Object.keys(kept).join(', '));
  check('the moderation is there too, one value per document', kept['moderation:old.moderated']?.taken?.[0]?.from === 'ann', Object.keys(kept).join(', '));
  check('and both are gone from localStorage', await page.evaluate(() => localStorage.getItem('skillparse_files:web-zh') === null
    && localStorage.getItem('skillparse_moderation') === null));
  const running = () => page.evaluate(async (path) => (await import('./js/infra/py.js')).py('read_file', { path }), SKILL);
  check('the edited file is the one the skills run with', (await running()).includes(MARK));
  check('the skills pane shows the file as edited', await page.evaluate(() => document.querySelectorAll('#skills .chip.edited, #skills .edited').length > 0));

  // 2. after a reload
  await page.reload();
  await ready(page);
  check('after the page is loaded again the edit is still the one that runs', (await running()).includes(MARK));
  check('and nothing was written back to localStorage', await page.evaluate(() => Object.keys(localStorage).every((k) => !k.startsWith('skillparse_files:') && k !== 'skillparse_moderation')));

  // 3. only the mode on screen is drawn
  await page.goto(`${BASE}/index.html?skills=web-zh&mode=expert`);
  await ready(page);
  await page.waitForSelector('#focus .fx-list');
  const drawn = () => page.evaluate(() => ['context', 'skills', 'tree', 'ai'].map((id) => document.getElementById(id).childElementCount));
  check('a page that opens in expert mode has not drawn the four panes of Raw mode', (await drawn()).every((n) => n === 0), JSON.stringify(await drawn()));
  await page.click('#mode-switch button[data-mode="manual"]');
  await page.waitForFunction(() => document.getElementById('context').childElementCount > 0 && document.getElementById('skills').childElementCount > 0);
  check('switching to Raw mode draws them', (await drawn()).slice(0, 2).every((n) => n > 0), JSON.stringify(await drawn()));
  await page.click('#mode-switch button[data-mode="expert"]');
  await page.waitForFunction(() => document.body.dataset.mode === 'expert');
  check('the toolbar is drawn in every mode: the timer shows the sentence', /⏱/.test(await page.textContent('#btn-timer')));

  check('no console errors', errs.length === 0, errs.slice(0, 5).join('\n      '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
