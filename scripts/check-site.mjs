import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Window } from 'happy-dom';

const origin = 'https://paintrush.takumilab.jp';
const base = process.argv[2] || '/';
const locs = [...readFileSync('dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const pages = new Set(locs);
assert.equal(pages.size, locs.length);
assert(pages.has(origin + '/') && pages.has(origin + '/en/'));
const titles = new Set();
for (const url of pages) {
  assert(url.startsWith(origin + '/') && url.endsWith('/'));
  const path = new URL(url).pathname;
  const window = new Window({
    settings: {
      disableJavaScriptEvaluation: true,
      disableCSSFileLoading: true,
      disableJavaScriptFileLoading: true,
    },
  });
  const doc = new window.DOMParser().parseFromString(
    readFileSync('dist' + path + 'index.html', 'utf8'),
    'text/html',
  );
  const attr = (selector, key = 'content') => doc.querySelector(selector)?.getAttribute(key);
  assert.equal(attr('link[rel=canonical]', 'href'), url);
  assert.equal(doc.querySelectorAll('h1').length, 1);
  const launchers = doc.querySelectorAll(`script[src="${base}play-pad.js"]`);
  assert.equal(launchers.length, path === '/' || path === '/en/' ? 1 : 0);
  const analytics = doc.querySelectorAll(`script:not([type="application/ld+json"]):not([src="${base}play-pad.js"])`);
  assert(analytics.length <= 1);
  if (analytics.length) {
    assert.equal(analytics[0].getAttribute('src'), base + 'analytics.js');
    assert.match(analytics[0].getAttribute('data-measurement'), /^G-[A-Z0-9]{6,20}$/);
  }
  assert(doc.title && !titles.has(doc.title));
  titles.add(doc.title);
  const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
  const page = graph.find((item) => item['@type'] === 'WebPage');
  assert.equal(page.url, url);
  assert.equal(page.name, doc.title);
  assert.equal(page.description, attr('meta[name=description]'));
  assert.equal(doc.title, attr('meta[property="og:title"]'));
  assert.equal(page.description, attr('meta[name="twitter:description"]'));
  const image = new URL(attr('meta[property="og:image"]'));
  assert.equal(image.origin, origin);
  assert(existsSync('dist' + image.pathname));
  if (path === '/') {
    const questions = graph.find((item) => item['@type'] === 'FAQPage').mainEntity;
    for (const q of questions) {
      assert(doc.body.textContent.includes(q.name));
      assert(doc.body.textContent.includes(q.acceptedAnswer.text));
    }
  }
  for (const el of doc.querySelectorAll('a[href], img[src], video[src], link[rel=stylesheet]')) {
    const ref = el.getAttribute('href') || el.getAttribute('src');
    if (ref.startsWith('https://')) continue;
    assert(ref.startsWith(base), ref);
    const file = ref.slice(base.length);
    assert(existsSync('dist/' + file + (ref.endsWith('/') ? 'index.html' : '')), ref);
  }
  await window.happyDOM.close();
}
console.log('Validated ' + pages.size + ' public pages');
