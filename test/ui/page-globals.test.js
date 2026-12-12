// The app keeps its names out of the page's global scope. Browser
// extensions (some crypto wallets, for example) inject scripts that
// declare globals such as `t`; when app.js declared the same names at
// the top level, the browser refused the whole file ("Identifier 't'
// has already been declared") and the page stayed as raw {{ }} templates.
const test = require('node:test');
const assert = require('node:assert/strict');
const { useBrowser, openApp, startButton } = require('./helpers');

useBrowser();

test('the app starts even when the page already has globals with its names', async (t) => {
  const page = await openApp(t, {
    pageScript: 'var t = function () {}; var th = 1; var app = {}; var router = {}; var language = "xx";'
  });

  await startButton(page).waitFor();
  assert.equal(await page.locator('nav a').first().innerText(), 'Home');
  assert.doesNotMatch(await page.locator('body').innerText(), /\{\{/);
});
