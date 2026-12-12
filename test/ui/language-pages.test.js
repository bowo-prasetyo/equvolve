// Each language's own page (en/, id/, ja/, made by scripts/build-pages.js):
// always in its language, working one folder down, followed by the
// address when the language is changed, and readable before (or
// without) the app's JavaScript.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { useBrowser, appUrl, openApp, status } = require('./helpers');

useBrowser();

const languageMenu = (page) => page.locator('nav select.language-select');
const pathOf = (page) => new URL(page.url()).pathname;

// Requests to the app's own server that failed: a file looked for in the
// language's folder instead of the app's.
function watchRequests(page) {
  const failed = [];
  const local = (url) => url.startsWith(appUrl());
  page.on('response', (r) => { if (r.status() >= 400 && local(r.url())) failed.push(`${r.status()} ${r.url()}`); });
  page.on('requestfailed', (r) => { if (local(r.url())) failed.push(`failed ${r.url()}`); });
  return failed;
}

test('ja/ is in Japanese whatever the browser and the stored choice say, and works there', async (t) => {
  const page = await openApp(t, { locale: 'id-ID' });
  await page.evaluate(() => localStorage.setItem('equvolve-language', 'id'));
  const failed = watchRequests(page);

  await page.goto(`${appUrl()}ja/#/`);
  await page.locator('#app .page-header').waitFor();

  assert.equal(await page.evaluate(() => document.documentElement.lang), 'ja');
  assert.equal(await languageMenu(page).inputValue(), 'ja');
  assert.match(await page.title(), /記号回帰/);
  assert.equal(await page.locator('#static-intro').count(), 0, 'the static introduction gives way to the app');
  assert.ok(await page.locator('.brand-mark').evaluate(img => img.complete && img.naturalWidth > 0), 'the logo loads');

  // a run, in the worker loaded from the app's folder
  await page.getByRole('button', { name: '進化を開始', exact: true }).click();
  await status(page).filter({ hasText: '世代' }).first().waitFor({ timeout: 30000 });

  // the About page, with the README's image and links resolved from the app's folder
  await page.locator('nav a').nth(1).click();
  await page.locator('.about h2').first().waitFor();
  assert.ok(await page.locator('.about img').first().evaluate(img => img.complete && img.naturalWidth > 0), 'the README logo loads');
  assert.equal(pathOf(page), '/ja/');

  assert.deepEqual(failed, []);
});

test('the main page follows the browser\'s language, and stays the main page', async (t) => {
  const page = await openApp(t, { locale: 'ja-JP' });

  assert.equal(await page.evaluate(() => document.documentElement.lang), 'ja');
  assert.match(await page.title(), /記号回帰/, 'the title follows the language shown');
  assert.match(await page.locator('meta[name="description"]').getAttribute('content'), /遺伝的プログラミング/);
  assert.equal(pathOf(page), '/');
});

test('choosing a language moves to its page, keeping the route and what is on it', async (t) => {
  const page = await openApp(t);

  await page.locator('#formula').fill('sin(x) + 1');
  await languageMenu(page).selectOption('ja');
  await page.locator('nav a', { hasText: 'ホーム' }).waitFor();

  assert.equal(pathOf(page), '/ja/');
  assert.equal(new URL(page.url()).hash, '#/');
  assert.match(await page.title(), /記号回帰/);
  assert.equal(await page.locator('#formula').inputValue(), 'sin(x) + 1', 'nothing reloads');

  // routes go on working in the new folder
  await page.locator('nav a').nth(1).click();
  await page.locator('.about h2').first().waitFor();
  assert.equal(pathOf(page), '/ja/');
  assert.equal(new URL(page.url()).hash, '#/about');

  // and the address can be reloaded or shared in this language
  await page.reload();
  await page.locator('.about h2').first().waitFor();
  assert.equal(await languageMenu(page).inputValue(), 'ja');

  await languageMenu(page).selectOption('id');
  await page.locator('nav a', { hasText: 'Beranda' }).waitFor();
  assert.equal(pathOf(page), '/id/');
  assert.equal(new URL(page.url()).hash, '#/about');
});

test('without JavaScript, a page shows its introduction in its language, and no raw templates', async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(`${appUrl()}id/`);

    const text = await page.locator('body').innerText();
    assert.match(text, /regresi simbolik dengan pemrograman genetik/);
    assert.match(text, /memerlukan JavaScript/);
    assert.doesNotMatch(text, /\{\{/);

    const links = await page.locator('#static-intro a').evaluateAll(as => as.map(a => a.href));
    assert.deepEqual(links, [`${appUrl()}en/`, `${appUrl()}ja/`]);
  } finally {
    await browser.close();
  }
});

test('if the app cannot start, the header shows and the raw templates do not', async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
    const page = await context.newPage();
    await page.goto(appUrl());

    assert.ok(await page.locator('#static-intro .tagline').isVisible());
    assert.ok(!(await page.locator('#app').isVisible()), 'v-cloak hides the templates');
    assert.ok(!(await page.locator('#static-intro .static-only').first().isVisible()), 'crawler-only text stays hidden');
    assert.doesNotMatch(await page.locator('body').innerText(), /\{\{/);
  } finally {
    await browser.close();
  }
});
