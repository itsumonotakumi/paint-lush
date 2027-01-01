// Compare the current local build to the public origin. Does not send analytics.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { Window } from 'happy-dom';

const origin = 'https://paintrush.takumilab.jp';
const local = path => readFileSync('dist' + path + (path.endsWith('/') ? 'index.html' : ''), 'utf8');
async function request(path) {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin);
  const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, path + ' HTTP ' + response.status);
  return response.text();
}
const win = new Window({ settings: {
  disableJavaScriptEvaluation: true, disableCSSFileLoading: true, disableJavaScriptFileLoading: true,
} });
const parse = html => new win.DOMParser().parseFromString(html, 'text/html');
const tags = doc => ({
  ga: doc.querySelector('script[data-measurement]')?.getAttribute('data-measurement'),
  google: doc.querySelector('meta[name="google-site-verification"]')?.content,
  bing: doc.querySelector('meta[name="msvalidate.01"]')?.content,
});
async function verify() {
  const before = process.argv.includes('--before');
  const doc = parse(await request('/'));
  assert(doc.querySelector('link[rel=canonical]')?.href === origin + '/', 'Check the existing production domain');
  const current = tags(doc);
  const candidate = tags(parse(local('/')));
  for (const [key, value] of Object.entries(current)) {
    console.log(key, value ? 'public tag found' : 'public tag absent');
    if (value || !before) assert(value === candidate[key], 'Production tag mismatch: ' + key);
  }
  assert(candidate.ga && /^G-[A-Z0-9]{6,20}$/.test(candidate.ga), 'Missing Paint Rush GA4 stream in build');
  if (before) return;
  const pages = [...local('/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
  assert(new Set(pages).size >= 21 && pages.includes('/mobile/'));
  const bundle = parse(local('/play/')).querySelector('script[type=module]')?.getAttribute('src');
  assert(bundle?.startsWith('/assets/') && local(bundle).includes('pad-status'));
  for (const path of ['/play/',bundle,'/sw.js','/rush-pad.js','/analytics.js','/robots.txt','/sitemap.xml',...pages,'/play/']) {
    const body = await request(path);
    assert(body.trim() === local(path).trim(), 'Public content differs from dist at ' + path);
    console.log('OK', path);
  }
  console.log('Static assets match. Browser, analytics receipt and webmaster dashboards need separate checks.');
}
try {
  const tries = process.argv.includes('--before') ? 1 : 3;
  for (let i=1; i<=tries; i++) {
    try { await verify(); break; }
    catch (error) {
      if (i === tries) throw error;
      console.warn(error.message);
      await delay(10000);
    }
  }
} finally { await win.happyDOM.close(); }
