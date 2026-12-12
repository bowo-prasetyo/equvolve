// Builds a page for each language, so search engines can find and index
// the interface in every language it is translated into.
//
//   npm run pages           writes the pages
//   npm run pages -- --check  fails if any page is out of date (the tests run this)
//
// index.html is the source. This script fills two regions in it:
//
//   <!-- page-head --> … <!-- /page-head -->
//     the title, description, canonical address, the hreflang links to
//     every language's page, and the link-preview (Open Graph) tags
//   <!-- page-intro --> … <!-- /page-intro -->
//     a static introduction (name, tagline, description, links to the
//     other languages) for crawlers and link previews that do not run
//     JavaScript; app.js removes it once the app is running
//
// and writes a copy of index.html into a folder for each language
// (en/index.html, id/index.html, ja/index.html) with both regions in that
// language, <html lang data-page-locale>, and paths one folder up. The
// main page, index.html, gets the English regions and is the x-default:
// it shows the visitor's language, chosen in the browser (see i18n.js).
//
// Run it after changing index.html, a meta.* or intro.* message, or
// header.tagline, or after adding a language.
const fs = require('fs');
const path = require('path');
const I18n = require('../i18n.js');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://bowo-prasetyo.github.io/equvolve/';

const esc = (s) => I18n.escapeHtml(String(s));

function messagesFor(locale) {
  const file = path.join(ROOT, 'locales', `${locale}.json`);
  I18n.setMessages(locale, JSON.parse(fs.readFileSync(file, 'utf8')));
  I18n.setLocale(locale);
  return (key) => I18n.t(key);
}

// og:locale wants language_TERRITORY.
const ogLocale = (locale) => I18n.LOCALES[locale].intl.replace('-', '_');

// The tags in <!-- page-head -->: `locale` is the page's language, and
// `url` its address (the main page's for the main page).
function headTags(locale, url) {
  const t = messagesFor(locale);
  const locales = I18n.pageLocales();

  return [
    `<title>${esc(t('meta.title'))}</title>`,
    `<meta name="description" content="${esc(t('meta.description'))}">`,
    `<link rel="canonical" href="${url}">`,
    ...locales.map(code => `<link rel="alternate" hreflang="${code}" href="${SITE}${code}/">`),
    `<link rel="alternate" hreflang="x-default" href="${SITE}">`,
    `<meta property="og:title" content="${esc(t('meta.title'))}">`,
    `<meta property="og:description" content="${esc(t('meta.description'))}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:locale" content="${ogLocale(locale)}">`,
    ...locales.filter(code => code !== locale)
      .map(code => `<meta property="og:locale:alternate" content="${ogLocale(code)}">`),
    `<meta property="og:image:alt" content="${esc(t('meta.imageAlt'))}">`
  ];
}

// The static introduction in <!-- page-intro -->. Paths are written from
// the main page; language pages get them one folder up, as every other
// path in the page.
function introTags(locale) {
  const t = messagesFor(locale);
  const others = I18n.pageLocales().filter(code => code !== locale)
    .map(code => `<a href="${code}/" hreflang="${code}" lang="${code}">${esc(I18n.LOCALES[code].name)}</a>`);

  // no space after full-width punctuation, as in Japanese "ほかの言語："
  const label = t('intro.languages');

  return [
    '<div id="static-intro" class="container static-intro">',
    '  <header class="page-header">',
    '    <h1 class="brand"><img src="assets/logo-mark.svg" alt="" class="brand-mark"> <span translate="no">Equ<span class="brand-accent">Volve</span></span></h1>',
    `    <p class="tagline">${esc(t('header.tagline'))}</p>`,
    '  </header>',
    `  <p class="static-only">${esc(t('meta.description'))}</p>`,
    `  <noscript><p>${esc(t('intro.noscript'))}</p></noscript>`,
    `  <p class="static-only">${esc(label)}${/[：）」]$/.test(label) ? '' : ' '}${others.join(' · ')}</p>`,
    '</div>'
  ];
}

// Put `lines` between <!-- name --> and <!-- /name -->, indented as the
// opening marker is.
function fillRegion(html, name, lines) {
  const pattern = new RegExp(`( *)<!-- ${name} -->\\n[\\s\\S]*?<!-- /${name} -->`);
  if (!pattern.test(html)) throw new Error(`index.html has no <!-- ${name} --> … <!-- /${name} --> region`);

  return html.replace(pattern, (_, indent) =>
    [`<!-- ${name} -->`, ...lines, `<!-- /${name} -->`].map(line => indent + line).join('\n'));
}

function setHtmlTag(html, attributes) {
  const tag = '<html ' + Object.entries(attributes).map(([k, v]) => `${k}="${v}"`).join(' ') + '>';
  return html.replace(/<html\b[^>]*>/, tag);
}

// Relative src and href values, one folder up: "style.css" becomes
// "../style.css". Absolute addresses, root paths and #fragments stay.
const upOneFolder = (html) =>
  html.replace(/(\s(?:src|href)=")(?![a-z][a-z0-9+.-]*:|\/|#)([^"]*)"/gi, '$1../$2"');

// Every page, as { 'index.html': html, 'ja/index.html': html, ... }.
function buildPages() {
  const source = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const fill = (html, locale, url) =>
    fillRegion(fillRegion(html, 'page-head', headTags(locale, url)), 'page-intro', introTags(locale));

  const pages = {
    'index.html': setHtmlTag(fill(source, I18n.DEFAULT_LOCALE, SITE), { lang: I18n.DEFAULT_LOCALE })
  };

  for (const locale of I18n.pageLocales()) {
    const html = fill(source, locale, `${SITE}${locale}/`);
    const attributes = { lang: locale, 'data-page-locale': locale };
    if (I18n.direction(locale) === 'rtl') attributes.dir = 'rtl';

    pages[`${locale}/index.html`] = upOneFolder(setHtmlTag(html, attributes));
  }

  I18n.setLocale(I18n.DEFAULT_LOCALE);
  return pages;
}

// The pages whose file differs from what buildPages makes.
function outdatedPages(pages = buildPages()) {
  return Object.keys(pages).filter((file) => {
    const target = path.join(ROOT, file);
    return !fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== pages[file];
  });
}

if (require.main === module) {
  const pages = buildPages();
  const outdated = outdatedPages(pages);

  if (process.argv.includes('--check')) {
    if (outdated.length) {
      console.error(`Out of date: ${outdated.join(', ')}. Run npm run pages.`);
      process.exit(1);
    }
    console.log('All language pages are up to date.');
  } else {
    for (const file of outdated) {
      fs.mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true });
      fs.writeFileSync(path.join(ROOT, file), pages[file]);
      console.log(`Wrote ${file}`);
    }
    if (!outdated.length) console.log('All language pages are up to date.');
  }
}

module.exports = { SITE, buildPages, outdatedPages, headTags, introTags };
