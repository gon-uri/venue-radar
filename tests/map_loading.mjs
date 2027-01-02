import assert from 'node:assert/strict';

// ADR-079: Leaflet, the land shapes and the map code load with the map, not with the page.
export async function checkMapLoading(page, url) {
  const browser = page.context().browser();
  async function visit(check, {address = url, onMapCode = route => route.continue(), width = 1440} = {}) {
    const own = await browser.newPage({viewport: {width, height: 1000}});
    const requests = [];
    const errors = [];
    own.on('pageerror', error => errors.push(error.message));
    await own.addInitScript(() => { Date.now = () => Date.parse('2026-10-06T12:00:00Z'); });
    await own.route('https://giscus.app/**', route => route.abort());
    await own.route(/static\/map\.(js|css)/, route => { requests.push(new URL(route.request().url()).pathname.split('/').pop()); return onMapCode(route); });
    try {
      await own.goto(address);
      await check(own, requests);
      assert.deepEqual(errors, []);
    } finally { await own.context().close(); }
  }
  const markers = own => own.locator('.city-marker');
  const drawn = own => own.waitForFunction(() => mapCode === 'ready');

  await visit(async (own, requests) => {
    await own.locator('#search').fill('vision');
    await own.locator('.deadline-toggle:visible').first().click();
    assert.deepEqual(requests, [], 'Reading the deadlines loads no map code');
    await own.locator('#tab-conferences').hover();
    await drawn(own);
    assert.deepEqual([...requests].sort(), ['map.css', 'map.js'], 'Pointing at the tab starts the load');
    assert(await own.locator('#panel-conferences').isHidden());
    await own.locator('#tab-conferences').click();
    const found = await markers(own).count();
    assert(found > 10 && found < 117, 'The map draws at once, with the filters already chosen');
    await own.locator('#search').fill('');
    await own.waitForFunction(() => document.querySelectorAll('.city-marker').length === 117);
    await own.locator('#tab-deadlines').click();
    await own.locator('#tab-conferences').click();
    assert.equal(requests.length, 2, 'The files load once');
    // The page's own styles still win over Leaflet's.
    assert.equal(await own.locator('.leaflet-bar a').first().evaluate(node => getComputedStyle(node).backgroundColor),
      await own.evaluate(() => { const probe = document.body.appendChild(document.createElement('i')); probe.style.color = 'var(--raised)'; const color = getComputedStyle(probe).color; probe.remove(); return color; }));
  });

  // A shared link that opens on the map, and a keyboard visitor.
  await visit(async own => { await drawn(own); assert.equal(await markers(own).count(), 117); }, {address: `${url}?tab=conferences`});
  await visit(async own => {
    await own.locator('#tab-deadlines').focus();
    await own.keyboard.press('ArrowRight');
    await drawn(own);
    assert(await markers(own).count() > 0);
  });

  // Slow: the space is kept and says what is coming. Blocked: the table stays complete.
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await visit(async own => {
    await own.locator('#tab-conferences').click();
    const waiting = () => own.locator('#conference-map').evaluate(node => [getComputedStyle(node, '::before').content, getComputedStyle(node, '::before').opacity]);
    assert.match((await waiting())[0], /Loading the map/);
    await own.waitForFunction(() => getComputedStyle(document.querySelector('#conference-map'), '::before').opacity === '1');
    const place = await own.locator('#upcoming-conferences-body tr:visible').first().boundingBox();
    release();
    await drawn(own);
    assert.equal((await waiting())[0], 'none');
    assert.equal((await own.locator('#upcoming-conferences-body tr:visible').first().boundingBox()).y, place.y, 'The table does not move when the map arrives');
  }, {onMapCode: async route => { await held; await route.continue(); }});
  await visit(async (own, requests) => {
    await own.locator('#tab-conferences').click();
    await own.locator('#map-empty:visible').waitFor();
    assert.equal(await own.locator('#map-empty').innerText(), 'The map could not load; the table below lists every conference.');
    assert(await own.locator('#conference-map').isHidden());
    const rows = own.locator('#upcoming-conferences-body tr:visible');
    const all = await rows.count();
    await own.locator('#search').fill('vision');
    await own.waitForFunction(n => document.querySelectorAll('#upcoming-conferences-body tr:not([hidden])').length < n, all);
    assert(await rows.count() > 0);
    assert(requests.length <= 2, 'A failed load is not tried on every filter');
  }, {onMapCode: route => route.abort(), width: 390});
  console.log('Map loading passed: no map code with the page; hover, click, keyboard and link load it once; slow and blocked loads.');
}
