// index.html: every script from another site is pinned to an exact
// version and carries a Subresource Integrity hash, so a changed or
// compromised file on the CDN is refused instead of run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const external = [...html.matchAll(/<script\b[^>]*\bsrc="(https?:[^"]+)"[^>]*>/g)];

test('index.html loads its libraries from a CDN', () => {
  assert.equal(external.length, 3);
});

for (const [tag, src] of external) {
  test(`${src} is pinned and has an integrity hash`, () => {
    assert.match(src, /@\d+\.\d+\.\d+\//, 'an exact version in the URL');
    assert.match(tag, /\bintegrity="sha(256|384|512)-[A-Za-z0-9+/]+=*"/, 'an integrity hash');
    assert.match(tag, /\bcrossorigin="anonymous"/, 'crossorigin="anonymous", which integrity checks need');
  });
}

// The link card: og:image points at the social preview on GitHub Pages,
// and that file is in the repository at the size the tags declare.
test('index.html links its social preview image, which exists at 1280 x 640', () => {
  const meta = (prop) => (html.match(new RegExp(`<meta property="${prop}" content="([^"]+)"`)) || [])[1];
  const url = meta('og:image');
  assert.equal(url, 'https://bowo-prasetyo.github.io/equvolve/assets/social-preview.png');
  const png = fs.readFileSync(path.join(__dirname, '..', 'assets', 'social-preview.png'));
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert.equal(png.readUInt32BE(16), Number(meta('og:image:width')));
  assert.equal(png.readUInt32BE(20), Number(meta('og:image:height')));
  assert.ok(png.length < 1024 * 1024, 'under the 1 MB GitHub allows');
});
