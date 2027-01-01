import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Window } from 'happy-dom';

const origin = 'https://paintrush.takumilab.jp';
const base = process.argv[2] || '/';
const xml = readFileSync('dist/sitemap.xml', 'utf8');
assert(xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => m[1]);
const locs = entries.map((entry) => entry.match(/<loc>([^<]+)<\/loc>/)[1]);
const pages = new Set(locs);
assert.equal(pages.size, locs.length);
assert(pages.size >= 21);
assert.equal(pages.has(origin + '/play/'), false);
assert(readFileSync('dist/robots.txt', 'utf8').includes('Sitemap: ' + origin + '/sitemap.xml'));
assert(pages.has(origin + '/') && pages.has(origin + '/en/'));
const titles = new Set();
const descriptions = new Set();
const topics = new Map([
  ['/', ['無料', '陣取りゲーム']],
  ['/guide/', ['ブラウザ', '色塗りゲーム']],
  ['/tips/', ['インクバトル', '無料']],
  ['/mobile/', ['スマホ', '陣取りゲーム']],
]);
for (const path of topics.keys()) assert(pages.has(origin + path), path);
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
  for (const target of ['rush', 'blockrush', 'mergerush', 'drumrush']) {
    const suffix = path === '/en/' && target !== 'drumrush' ? (target === 'mergerush' ? 'en' : 'en/') : '';
    assert(doc.querySelector('a[href="https://' + target + '.takumilab.jp/' + suffix + '"]'), path);
  }
  assert(doc.querySelector('a[href="https://x.com/Itutaku3D"]'));
  assert(doc.querySelector('a[href="https://www.threads.com/@itsumonotakumi"]'));
  assert(doc.body.textContent.includes('© 2027 いつもの匠'));
  if (path === '/' || path === '/en/') {
    for (const lang of ['ja', 'en', 'x-default']) {
      assert.equal(attr('link[hreflang="' + lang + '"]', 'href'), origin + (lang === 'en' ? '/en/' : '/'));
    }
  }
  if (path === '/') {
    for (const [name, value] of [['google-site-verification', process.env.GOOGLE_SITE_VERIFICATION], ['msvalidate.01', process.env.BING_SITE_VERIFICATION]]) {
      if (value) assert(attr('meta[name="' + name + '"]') === value, name);
    }
  }
  if (process.env.GA4_MEASUREMENT_ID) assert(attr('script[data-measurement]', 'data-measurement') === process.env.GA4_MEASUREMENT_ID, path);
  assert.equal(doc.querySelectorAll('h1').length, 1);
  const pad = doc.querySelectorAll('script[src="' + base + 'rush-pad.js"]');
  assert.equal(pad.length, 1);
  const analytics = [...doc.querySelectorAll('script:not([type="application/ld+json"])')].filter(el => el !== pad[0]);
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
  const id = path === '/' || path === '/en/' ? 'battle' : path.match(/^\/(?:characters|stages)\/([^/]+)\/$/)?.[1];
  const expected = id ? origin + '/media/' + id + '.webp' : undefined;
  const entry = entries[locs.indexOf(url)];
  assert.equal(entry.match(/<image:loc>([^<]+)<\/image:loc>/)?.[1], expected, url);
  assert.equal(page.primaryImageOfPage?.contentUrl, expected, url);
  if (id) {
    assert.equal(page.primaryImageOfPage['@type'], 'ImageObject');
    assert(doc.querySelector(`main img[src="${base}media/${id}.webp"][alt]:not([alt=""])`), url);
  }
  assert.equal(page.name, doc.title);
  assert.equal(page.description, attr('meta[name=description]'));
  assert.equal(doc.title, attr('meta[property="og:title"]'));
  assert.equal(page.description, attr('meta[name="twitter:description"]'));
  assert.equal(page.description, attr('meta[property="og:description"]'));
  assert.equal(doc.title, attr('meta[name="twitter:title"]'));
  assert.equal(url, attr('meta[property="og:url"]'));
  assert(page.description && !descriptions.has(page.description), path);
  descriptions.add(page.description);
  assert.equal(page.about['@id'], origin + '/#game');
  assert(attr('meta[name=robots]').split(',').includes('index'));
  assert.equal(attr('a.play', 'href'), base + 'play/');
  for (const term of topics.get(path) || []) {
    assert(page.description.includes(term), path + ' description: ' + term);
    assert(doc.querySelector('main').textContent.includes(term), path + ' body: ' + term);
  }
  const image = new URL(attr('meta[property="og:image"]'));
  assert.equal(image.origin, origin);
  assert(existsSync('dist' + image.pathname));
  if (path === '/') {
    for (const target of topics.keys()) {
      if (target !== '/') assert(doc.querySelector('main a[href="' + base + target.slice(1) + '"]'), target);
    }
    const game = graph.find((item) => item['@id'] === page.about['@id']);
    assert.equal(game.offers.price, 0);
    assert.equal(game.isAccessibleForFree, true);
    assert(existsSync('dist' + new URL(game.screenshot).pathname));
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
