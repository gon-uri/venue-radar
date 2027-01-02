import assert from 'node:assert/strict';

// Regressions for ADR-069: search by word starts, aliases and regions, a
// suggestion for misspelt names, and the meeting dates and host city in every row.
export async function checkSearch(page, url) {
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(url);
  const find = async query => {
    await page.locator('#search').fill(query);
    return page.$$eval('[data-deadline-group]:not([hidden])', rows => rows.map(row => ({edition: row.dataset.edition, where: row.querySelector('.where').textContent})));
  };
  const ids = async query => (await find(query)).map(row => row.edition).sort();
  const usa = await find('USA');
  assert(usa.length > 10 && usa.every(row => /USA/.test(row.where)), 'USA finds meetings in the USA only');
  assert.deepEqual(await ids('united states'), await ids('USA'));
  assert.deepEqual(await ids('NIPS'), await ids('NeurIPS'));
  assert((await ids('NeurIPS')).includes('neurips-2027'));
  assert.deepEqual(await ids('explainable'), await ids('XAI'));
  assert((await ids('XAI')).length > 20);
  assert.deepEqual(await ids('large language models'), await ids('LLM'));
  const europe = await find('Europe');
  assert(europe.length > 20 && europe.some(row => row.where === 'Lisbon, Portugal'), 'Regions of known host cities are searchable');
  // A row shortens the state (ADR-080); its full name still finds the meeting.
  const california = await find('California');
  assert(california.length > 3 && california.every(row => /^[^,]+, CA, USA$/.test(row.where)), JSON.stringify(california));

  // A misspelt name: the query is repeated and one button repairs it.
  assert.equal((await find('nuerips')).length, 0);
  const empty = page.locator('#deadlines-empty');
  assert.match(await empty.innerText(), /^No conferences match "nuerips"\./);
  await empty.getByRole('button', {name: 'Search for "neurips"'}).click();
  assert.equal(await page.locator('#search').inputValue(), 'neurips');
  assert(await page.locator('[data-deadline-group][data-edition="neurips-2027"]').isVisible());
  assert(await page.evaluate(() => document.activeElement.id === 'search'));

  // Dates, then the place, sit under the name at every width without overflow (ADR-080).
  await page.locator('#search').fill('');
  assert.equal(await page.locator('[data-deadline-group][data-edition="uai-2027"] .where').textContent(), 'No place yet');
  const icml = page.locator('[data-deadline-group][data-edition="icml-2027"] .where-when');
  for (const [width, height] of [[1440, 900], [1200, 900], [900, 900], [768, 1000], [390, 844], [320, 700]]) {
    await page.setViewportSize({width, height});
    assert(await icml.isVisible());
    assert.match(await icml.innerText(), /^Meeting:\s+Jul\s31–Aug\s6\s+Rio de Janeiro, Brazil$/);
    // The dot stays with the dates, so a second line starts with the place.
    assert.equal(await icml.locator('.when').evaluate(when => getComputedStyle(when, '::after').content), '"\u00a0·"');
    assert(await page.$$eval('[data-deadline-group]:not([hidden]) .where-when', items => items.every(item => {
      const cell = item.closest('td').getBoundingClientRect();
      return [...item.querySelectorAll('.where, .when')].every(part => part.getBoundingClientRect().right <= cell.right + 1);
    })), `Dates and place stay inside their cell at ${width}px`);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  }
  await page.setViewportSize({width: 1440, height: 1000});
  console.log('Search passed: word starts, aliases, regions, suggestion, shortened states, and dates with host city at six widths.');
}
