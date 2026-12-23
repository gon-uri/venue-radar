import assert from 'node:assert/strict';

// Regressions for ADR-070: finished editions live on their series page, old
// links to them follow, and every row links to its series page.
export async function checkMovedEditions(page, url) {
  const base = url.split('#')[0].split('?')[0];
  // Polls the address: the redirect replaces the hash navigation, which
  // waitForURL reports as an aborted load.
  const arrives = async () => {
    for (let tries = 0; tries < 150 && !/\/series\/icml\/#icml-2026$/.test(page.url()); tries += 1) await page.waitForTimeout(200);
    assert.match(page.url(), /\/series\/icml\/#icml-2026$/);
    await page.waitForLoadState();
  };
  await page.setViewportSize({width: 1440, height: 1000});
  for (const hash of ['icml-2026', 'deadline-icml-2026', 'conference-icml-2026']) {
    await page.goto('about:blank');
    await page.goto(`${base}#${hash}`);
    await arrives();
  }
  await page.goto(base);
  assert.equal(await page.locator('[data-edition="icml-2026"]').count(), 0, 'The finished edition left the main page');
  await page.evaluate(() => { location.hash = '#icml-2026'; });
  await arrives();
  await page.goto(base);
  // A series with nothing upcoming keeps its latest edition, so search finds it.
  await page.locator('#tab-conferences').click();
  await page.locator('#search').fill('NODYCON');
  assert.equal(await page.locator('#past-conferences-body [data-edition="nodycon-2026"]:not([hidden])').count(), 1);
  await page.locator('#search').fill('');
  const icml = page.locator('#upcoming-conferences-body [data-edition="icml-2027"] .series-page-link');
  assert.equal(await icml.getAttribute('href'), 'series/icml/');
  for (const [width, height] of [[1440, 1000], [768, 1000], [390, 844], [320, 700]]) {
    await page.setViewportSize({width, height});
    if (width <= 760 && !(await icml.isVisible())) await page.locator('#upcoming-conferences-body [data-edition="icml-2027"] .mobile-info-toggle').click();
    assert(await icml.isVisible(), `The series page link shows at ${width}px`);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  }
  await page.setViewportSize({width: 1440, height: 1000});
  await page.locator('#tab-deadlines').click();
  const row = page.locator('[data-deadline-group][data-edition="icml-2027"]');
  await row.locator('.deadline-toggle').click();
  assert(await row.locator('.evidence-line .series-page-link').isVisible());
  console.log('Moved editions passed: old links follow, latest edition kept without a successor, series page links at four widths.');
}
