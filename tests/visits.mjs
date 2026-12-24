import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';

// Serves the built pages at the public address, offline, and records what the
// visit counter would send (ADR-071). Nothing reaches GoatCounter.
const HOME = 'https://gon-uri.github.io/venue-radar/';
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};

export async function checkVisits(browser, root) {
  const context = await browser.newContext();
  const sent = [];
  const outside = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === 'venue-radar.goatcounter.com') {
      sent.push({path: url.pathname, ...Object.fromEntries(url.searchParams)});
      return route.fulfill({status: 200, contentType: 'image/gif', body: ''});
    }
    if (url.href === 'https://example.org/links?q=private') return route.fulfill({contentType: 'text/html', headers: {'referrer-policy': 'unsafe-url'}, body: `<a href="${HOME}">Venue Radar</a>`});
    if (!url.href.startsWith(HOME)) {
      if (url.protocol.startsWith('http')) outside.push(url.hostname);
      return route.abort();
    }
    let file = decodeURIComponent(url.pathname.slice('/venue-radar/'.length));
    if (!file || file.endsWith('/')) file += 'index.html';
    try {
      return await route.fulfill({contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: await readFile(path.join(root, file))});
    } catch (error) {
      return route.fulfill({status: 404, body: ''});
    }
  });
  const page = await context.newPage();
  const visit = async (action, expected) => {
    sent.length = 0;
    await action();
    for (let i = 0; i < 100 && !sent.length; i += 1) await page.waitForTimeout(100);
    await page.waitForTimeout(300);
    assert.equal(sent.length, 1, `One visit is counted, got ${JSON.stringify(sent)}`);
    const {t, s, ...rest} = sent[0];
    assert(t && Number(s) > 0, 'Title and screen width are sent');
    assert.deepEqual(rest, {path: '/count', b: '153', ...expected});
  };
  // Shortlists, searches and sign-in codes stay in the browser; campaign labels do not.
  await visit(() => page.goto(`${HOME}?list=icml.neurips&q=secret&giscus=token&utm_source=newsletter`), {p: '/venue-radar/', q: '?utm_source=newsletter'});
  await visit(() => page.goto(`${HOME}series/icml/`), {p: '/venue-radar/series/icml/'});
  // A visit from elsewhere names the page, not its query; moves inside the site name nothing.
  await page.goto('https://example.org/links?q=private');
  await visit(() => page.click('a'), {p: '/venue-radar/', r: 'https://example.org/links'});
  await visit(() => page.evaluate(home => { location.href = `${home}series/icml/`; }, HOME), {p: '/venue-radar/series/icml/'});
  // An old link to a moved edition counts its destination only.
  await page.goto('about:blank');
  await visit(() => page.goto(`${HOME}#icml-2026`).catch(() => {}), {p: '/venue-radar/series/icml/'});
  // Favourites are saved, and the counter leaves nothing of its own behind.
  await visit(() => page.goto(HOME), {p: '/venue-radar/'});
  const star = page.locator('[data-star]:visible').first();
  const slug = await star.getAttribute('data-star');
  await star.click();
  await visit(() => page.reload(), {p: '/venue-radar/'});
  assert.equal(await page.locator(`[data-star="${slug}"]`).first().getAttribute('aria-pressed'), 'true', 'A favourite survives a reload');
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(key => !key.startsWith('venue-radar'))), []);
  assert.deepEqual(await context.cookies(), [], 'No cookies are set');
  assert.deepEqual(outside.filter(host => /google|goatcounter|zgo/.test(host)), [], 'No other statistics host is contacted');
  await context.close();
  console.log('Visits passed: one per page view, no cookies, no private address parts, redirects once, favourites kept.');
}
