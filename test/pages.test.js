// The page for each language (en/, id/, ja/) made from index.html by
// scripts/build-pages.js: up to date, in its language, and linked to the
// others the way search engines expect (canonical, hreflang, og:locale).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const I18n = require('../i18n.js');
const { SITE, buildPages, outdatedPages } = require('../scripts/build-pages.js');

const ROOT = path.join(__dirname, '..');
const pages = buildPages();
const LANGUAGES = ['en', 'id', 'ja'];

const messages = (locale) => JSON.parse(fs.readFileSync(path.join(ROOT, 'locales', `${locale}.json`), 'utf8'));
const attr = (html, selector) => {
  const match = html.match(selector);
  return match ? match[1] : null;
};
const all = (html, pattern) => [...html.matchAll(pattern)].map(m => m.slice(1));

test('the language pages in the repository are up to date (run npm run pages)', () => {
  assert.deepEqual(outdatedPages(pages), []);
});

test('there is a page for each language, and the main page', () => {
  assert.deepEqual(Object.keys(pages).sort(), ['en/index.html', 'id/index.html', 'index.html', 'ja/index.html']);
  assert.deepEqual(I18n.pageLocales(), LANGUAGES);
});

for (const locale of LANGUAGES) {
  test(`the ${locale}/ page is in ${I18n.LOCALES[locale].name}`, () => {
    const html = pages[`${locale}/index.html`];
    const m = messages(locale);

    assert.match(html, new RegExp(`<html lang="${locale}" data-page-locale="${locale}">`));
    assert.equal(attr(html, /<title>([^<]*)<\/title>/), I18n.escapeHtml(m['meta.title']));
    assert.equal(attr(html, /<meta name="description" content="([^"]*)">/), I18n.escapeHtml(m['meta.description']));
    assert.equal(attr(html, /<meta property="og:title" content="([^"]*)">/), I18n.escapeHtml(m['meta.title']));
    assert.equal(attr(html, /<meta property="og:locale" content="([^"]*)">/), I18n.LOCALES[locale].intl.replace('-', '_'));
    assert.ok(html.includes(I18n.escapeHtml(m['header.tagline'])), 'the static introduction is translated');
    assert.ok(html.includes(I18n.escapeHtml(m['intro.noscript'])));

    // its own address is canonical
    assert.equal(attr(html, /<link rel="canonical" href="([^"]*)">/), `${SITE}${locale}/`);
    assert.equal(attr(html, /<meta property="og:url" content="([^"]*)">/), `${SITE}${locale}/`);

    // the static introduction links to the other languages
    const links = all(html, /<a href="([^"]*)" hreflang="([^"]*)"/g);
    assert.deepEqual(links, LANGUAGES.filter(c => c !== locale).map(c => [`../${c}/`, c]));
  });
}

test('every page lists every language and the x-default, the same way (hreflang)', () => {
  const expected = [...LANGUAGES.map(c => [c, `${SITE}${c}/`]), ['x-default', SITE]];

  for (const [file, html] of Object.entries(pages)) {
    assert.deepEqual(all(html, /<link rel="alternate" hreflang="([^"]*)" href="([^"]*)">/g), expected, file);
  }
});

test('the main page is the English x-default, which leaves the language to the browser', () => {
  const html = pages['index.html'];

  assert.match(html, /<html lang="en">/);
  assert.doesNotMatch(html, /data-page-locale/);
  assert.equal(attr(html, /<link rel="canonical" href="([^"]*)">/), SITE);
  assert.equal(attr(html, /<title>([^<]*)<\/title>/), messages('en')['meta.title']);
});

test('the language pages find the app\'s files one folder up', () => {
  for (const locale of LANGUAGES) {
    const html = pages[`${locale}/index.html`];
    const relative = all(html, /\s(?:src|href)="(?![a-z][a-z0-9+.-]*:|\/|#)([^"]*)"/gi).map(([v]) => v);

    assert.ok(relative.length > 5, 'favicons, stylesheet, scripts, logo');
    assert.deepEqual(relative.filter(v => !v.startsWith('../')), [], `${locale}/index.html`);
    for (const file of ['style.css', 'i18n.js', 'app.js', 'favicon.svg']) {
      assert.ok(relative.includes(`../${file}`), `${locale}/index.html loads ../${file}`);
    }
  }
});

test('apart from the generated parts, every page is index.html', () => {
  const strip = (html) => html
    .replace(/<html\b[^>]*>/, '')
    .replace(/<!-- page-head -->[\s\S]*?<!-- \/page-head -->/, '')
    .replace(/<!-- page-intro -->[\s\S]*?<!-- \/page-intro -->/, '')
    .replace(/(\s(?:src|href)=")\.\.\//g, '$1');

  for (const [file, html] of Object.entries(pages)) {
    assert.equal(strip(html), strip(pages['index.html']), file);
  }
});
