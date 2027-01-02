import assert from 'node:assert/strict';
import {clearFilters, reload} from './ui.mjs';

// Regressions for ADR-064 (Plan B after a rejection, since ADR-082 the question of the
// list with the day after the decision filled in) and ADR-065 (shareable shortlist
// link). Both are focus views: one banner, a URL parameter, and an exit that restores
// the full table.
export async function checkPlanBAndShortlist(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const freeze = () => page.evaluate(() => { Date.now = () => Date.parse('2026-11-25T12:00:00Z'); applyFilters(); });
  const visible = () => page.$$eval('[data-deadline-group]:not([hidden])', rows => rows.map(row => row.dataset.edition));
  const banner = page.locator('#focus-banner');
  const eligible = ['open', 'scheduled', 'opportunity', 'estimated'];
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(base);
  await freeze();
  await page.evaluate(() => localStorage.removeItem('venue-radar:starred'));
  await reload(page);
  await freeze();
  const everything = await visible();

  // The Plan B link sits under a future decision, in the expanded schedule only.
  const pakdd = page.locator('[data-deadline-group][data-edition="pakdd-2027"]');
  const planB = pakdd.locator('[data-plan-b]');
  assert(!(await planB.isVisible()), 'Collapsed rows hide the Plan B link');
  await pakdd.locator('.deadline-toggle').click();
  assert.equal(await planB.innerText(), 'If rejected: fitting venues still open after this decision');
  await planB.click();
  assert(await banner.isVisible());
  assert.equal(await banner.locator('[data-focus-text]').innerText(),
    `Plan B for PAKDD 2027: ${(await visible()).length} venues in the same field take full papers the day after its decision on Feb 26, 2027. Each row shows the step that is open then.`);
  assert.match(page.url(), /[?&]after=pakdd-2027(&|$)/);
  const rows = await visible();
  assert(rows.length >= 10 && rows.length < everything.length, `Plan B narrows the list (${rows.length})`);
  assert(rows.includes('ecml-pkdd-2027') && rows.includes('neurips-2027'), 'Same-field venues open after Feb 26 are listed');
  assert(!rows.some(edition => edition.startsWith('pakdd-')), 'The rejecting series is not its own Plan B');
  // ESWC's only routes after Feb 26 are posters and extended abstracts; UAI
  // closes an hour after the decision. Neither is a Plan B for a paper.
  assert(!rows.includes('eswc-2027') && !rows.includes('uai-2027'));
  // The sentence above the list asks the same thing, and the rows answer it.
  assert.deepEqual(await page.locator('#question select').evaluateAll(menus => menus.map(menu => [menu.value, menu.selectedOptions[0].textContent])),
    [['full', 'full paper'], ['plan', 'after PAKDD decides, Feb 26, 2027']]);
  assert(await page.$$eval('[data-deadline-group]:not([hidden]) [data-spare]', items => items.every(item => /^(~?[1-9]\d* days? after it|may close first|until \w{3} \d\d:\d\d)$/.test(item.textContent))));
  // The other tab lists the same venues, and the banner counts them there; a range does not narrow them.
  await page.locator('#tab-conferences').click();
  assert.deepEqual((await page.$$eval('[data-conference-row]:not([hidden])', items => items.map(row => row.dataset.edition))).sort(), [...rows].sort());
  await page.evaluate(() => { withinDays = 30; applyFilters(); });
  assert.equal(await banner.locator('[data-focus-text]').innerText(), `Plan B for PAKDD 2027: ${rows.length} venues in the same field take full papers the day after its decision on Feb 26, 2027.`);
  await page.locator('#tab-deadlines').click();
  const near = (await visible()).length;
  assert(near < rows.length);
  assert(new RegExp(`^Plan B for PAKDD 2027: (${near || 'no'}) venues? in the same field that match(es)? your filters `).test(await banner.locator('[data-focus-text]').innerText()));
  await page.evaluate(() => setWithin(0));
  await page.evaluate(() => applyFilters());
  // The number beside a field says what pressing it lists.
  const field = page.locator('[data-family-toggle="neuroscience"]');
  const promised = Number(await field.evaluate(input => input.closest('label').querySelector('.facet-n').firstChild.data));
  await field.check();
  assert.equal((await visible()).length, promised);
  await field.uncheck();
  // No venue, no word about rows.
  await page.evaluate(() => { search.value = 'zzzz'; applyFilters(); });
  assert.match(await banner.locator('[data-focus-text]').innerText(), /^Plan B for PAKDD 2027: no venue .* on Feb 26, 2027\.$/);
  await page.evaluate(() => { search.value = ''; applyFilters(); });
  // Every listed venue shares a central family with PAKDD (ML & Data Science).
  assert(await page.$$eval('[data-deadline-group]:not([hidden])', items => items.every(row => row.dataset.families.split(' ').includes('ml-ai'))));
  // "Every field" widens it; a field the reader chooses takes the place of the same field.
  const wider = banner.locator('[data-focus-field]');
  await wider.click();
  assert.match(page.url(), /[?&]field=any(&|$)/);
  assert((await visible()).length > rows.length);
  assert.match(await banner.locator('[data-focus-text]').innerText(), /^Plan B for PAKDD 2027: \d+ venues in any field take full papers the day after/);
  await wider.click();
  assert.doesNotMatch(page.url(), /field=/);
  await page.locator('[data-family-toggle="neuroscience"]').check();
  assert(await wider.isHidden());
  assert.match(await banner.locator('[data-focus-text]').innerText(), / venues that match your filters take full papers /);
  assert(await page.$$eval('[data-deadline-group]:not([hidden])', items => items.length > 0 && items.every(row => row.dataset.families.split(' ').includes('neuroscience'))));
  await page.locator('[data-family-toggle="neuroscience"]').uncheck();
  assert.deepEqual(await visible(), rows);
  assert.equal(await banner.locator('[data-focus-clear]').innerText(), 'Clear Plan B');
  await banner.locator('[data-focus-clear]').press('Enter');
  assert(await banner.isHidden());
  assert.deepEqual(await visible(), everything, 'Clear Plan B restores the list');
  assert.deepEqual(await page.locator('#question select').evaluateAll(menus => menus.map(menu => menu.value)), ['any', ''], 'The question goes with it');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'ask-day', 'The focus stays near the list');
  assert.doesNotMatch(page.url(), /after=/);
  // ADR-078: rows show what is left after the decision. ICME's main papers close
  // before ICASSP answers, so it is no place for a full paper. Asked for any
  // submission, its row offers the workshop papers instead, and says so although main
  // papers are still open today (ADR-080, ADR-082).
  const icme = page.locator('[data-deadline-group][data-edition="icme-2027"]');
  const step = () => icme.locator('[data-next-what]').innerText();
  const note = icme.locator('[data-papers-note]:visible');
  const usual = await step();
  assert.equal(await note.count(), 0);
  const follow = async (edition) => {
    await page.goto(`${base}?after=${edition}`);
    await freeze();
  };
  await follow('icassp-2027');
  assert(!(await visible()).includes('icme-2027'));
  await page.locator('#ask-kind').selectOption('any');
  assert.match(page.url(), /[?&]after=icassp-2027(&|$)/);
  assert.match(page.url(), /[?&]kind=any(&|$)/);
  assert((await visible()).includes('icme-2027'));
  assert.match(await banner.locator('[data-focus-text]').innerText(), / take submissions the day after its decision on /);
  assert.equal(await step(), 'Workshop paper');
  assert.notEqual(await step(), usual);
  assert.deepEqual(await note.allInnerTexts(), ['Main papers closed']);
  assert.match(await note.getAttribute('data-tip'), /^Main papers close Dec 30, before that decision\./);
  const early = () => page.evaluate(() => deadlineGroups.filter(row => !row.hidden && stateByRow.get(row).action.time <= focus.decision.time).length);
  assert.equal(await early(), 0, 'No row in a Plan B is dated before the decision');
  await banner.locator('[data-focus-clear]').click();
  assert.equal(await step(), usual, 'Leaving the Plan B restores the usual step');
  assert.equal(await note.count(), 0);
  // Papers registered in time are no Plan B: AAMAS's Blue Sky abstract closed on
  // November 5, after WSDM's decision; only its registered papers are still due.
  await follow('wsdm-2027');
  await page.evaluate(() => { Date.now = () => Date.parse('2026-11-07T12:00:00Z'); focus = planBFocus('wsdm-2027'); applyFilters(); });
  assert(!(await visible()).includes('aamas-2027'));
  await banner.locator('[data-focus-clear]').click();
  assert((await visible()).includes('aamas-2027'));
  // The same in a tab that stays open while a first step closes: IJCAI's abstract on January 5.
  const setDay = (edition, time) => page.evaluate(([edition, time]) => { Date.now = () => Date.parse(time); focus = planBFocus(edition); applyFilters(); }, [edition, time]);
  await setDay('aaai-2027', '2027-01-05T11:58:00Z');
  assert((await visible()).includes('ijcai-2027'));
  await page.evaluate(() => { Date.now = () => Date.parse('2027-01-05T12:00:00Z'); refreshInPlace(); });
  const kept = await visible();
  assert(!kept.includes('ijcai-2027'));
  await page.evaluate(() => { focus = planBFocus('aaai-2027'); applyFilters(); });
  assert.deepEqual(kept, await visible(), 'As after a reload');
  assert.equal(await page.locator('#result-count').getAttribute('title'), '', 'Nothing is listed that does not count as open');
  // After the decision the rows speak of today: the note stands beside the step that is left.
  const interspeech = page.locator('[data-deadline-group][data-edition="interspeech-2027"] [data-papers-note]:visible');
  await setDay('icassp-2027', '2027-03-04T12:00:00Z');
  assert.match(await interspeech.getAttribute('data-tip'), /^Main papers closed \w{3} \d+( \(estimated\))?\./);
  await banner.locator('[data-focus-clear]').click();
  await freeze();
  // A link to an open venue outside the Plan B leaves it, without listing closed venues.
  await follow('pakdd-2027');
  await page.evaluate(() => { location.hash = '#icml-2027'; });
  await page.waitForFunction(() => focus === null);
  assert(await page.locator('[data-deadline-group][data-edition="icml-2027"]').isVisible());
  assert.deepEqual(await visible(), everything);
  assert.doesNotMatch(page.url(), /all=1/);
  // The banner names the day the schedule shows, not the UTC day.
  await follow('kdd-2027');
  assert.match(await banner.locator('[data-focus-text]').innerText(), /its decision on May 16, 2027 \(estimated\)\./);
  assert.equal(await page.locator('#ask-day').evaluate(menu => menu.selectedOptions[0].textContent), 'after KDD decides, ~May 16, 2027');
  // Days counted from a decision that is our estimate are estimates, also to a published deadline.
  const counted = await page.evaluate(() => [...document.querySelectorAll('[data-plan-b]')].map(button => planBFocus(button.dataset.planB))
    .filter(plan => plan?.decision.estimated && plan.decision.time > Date.now()).flatMap(plan => {
      focus = {...plan, families: null};
      applyFilters();
      return deadlineGroups.filter(row => !row.hidden && !stateByRow.get(row).action.estimated).map(row => row.querySelector('[data-spare]').textContent);
    }));
  assert(counted.length > 3 && counted.every(text => /^(~\d+ days? after it|until )/.test(text)), `${counted}`);
  // FORC decides twice: after the first answer the link moves to the second.
  await follow('forc-2027');
  const forc = page.locator('[data-deadline-group][data-edition="forc-2027"]');
  const links = () => forc.locator('.plan-b-line').evaluateAll(lines => lines.filter(line => !line.hidden).map(line => line.closest('[data-deadline-row]').dataset.deadlineType));
  assert.deepEqual(await links(), ['notification']);
  await page.evaluate(() => { Date.now = () => Date.parse('2027-01-02T12:00:00Z'); focus = planBFocus('forc-2027'); applyFilters(); });
  assert.deepEqual(await links(), ['second_cycle_notification']);
  assert.match(await banner.locator('[data-focus-text]').innerText(), /its decision on Mar 31\./);
  // Who waits for a decision mostly finds its venue among the closed ones: the Plan B
  // lists the venues that fit, and no other.
  await page.evaluate(() => { location.hash = '#pakdd-2027'; });
  await page.waitForFunction(() => document.querySelector('#deadline-pakdd-2027').dataset.expanded === 'true');
  assert.match(page.url(), /all=1/);
  await page.locator('#deadline-pakdd-2027 [data-plan-b]').click();
  const kinds = await page.$$eval('[data-deadline-group]:not([hidden])', items => items.map(row => stateByRow.get(row).kind));
  assert(kinds.length > 5 && kinds.every(kind => eligible.includes(kind)), `${kinds}`);
  await page.goto(base);
  await freeze();

  // A decision that has passed offers no Plan B.
  assert.equal(await page.locator('[data-plan-b="pakdd-2026"]').count() === 0
    || await page.locator('[data-plan-b="pakdd-2026"]').evaluate(button => button.closest('.plan-b-line').hidden), true);

  // Shortlist: stars produce a link; opening it shows those series only.
  assert(await page.locator('#share-starred').isHidden(), 'No stars, no share button');
  await page.locator('[data-deadline-group][data-edition="pakdd-2027"] [data-star]').click();
  await page.locator('[data-deadline-group] [data-star="neurips"]').first().click();
  assert(await page.locator('#share-starred').isVisible());
  const link = await page.evaluate(() => shortlistUrl());
  assert.equal(link, 'https://gon-uri.github.io/venue-radar/?list=neurips,pakdd');
  await page.evaluate(() => localStorage.removeItem('venue-radar:starred'));
  await page.goto(`${base}?list=pakdd,neurips,not-a-series`);
  await freeze();
  assert.equal(await banner.locator('[data-focus-text]').innerText(), 'Shared shortlist: 2 series (NeurIPS, PAKDD).');
  assert.deepEqual(new Set(await visible()), new Set(['pakdd-2027', 'neurips-2027']));
  assert.match(page.url(), /[?&]list=neurips,pakdd(&|$)/, 'Unknown series are dropped from the link');
  await banner.locator('[data-focus-star]').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('venue-radar:starred')), '["neurips","pakdd"]');
  assert(await banner.locator('[data-focus-star]').isHidden(), 'Once starred, the offer disappears');
  // The conferences tab follows the same shortlist.
  await page.locator('#tab-conferences').click();
  assert(await page.$$eval('[data-conference-row]:not([hidden])', items => items.every(row => ['pakdd', 'neurips'].includes(row.dataset.seriesSlug))));
  await page.locator('#tab-deadlines').click();
  await clearFilters(page);
  assert(await banner.isHidden(), 'Clear filters ends the focus view');
  assert.doesNotMatch(page.url(), /list=/);

  // ADR-062: the field picker points every subscribe action at that family's feed.
  const menu = page.locator('#calendar-menu');
  await menu.locator('summary').click();
  await menu.locator('#feed-family').selectOption('families/neuroscience.ics');
  const actions = menu.locator('#feed-family').locator('xpath=..').locator('[data-feed-actions]');
  assert.equal(await actions.locator('[data-feed-webcal]').getAttribute('href'), 'webcal://gon-uri.github.io/venue-radar/families/neuroscience.ics');
  assert.equal(await actions.locator('[data-copy-feed]').getAttribute('data-copy-feed'), 'https://gon-uri.github.io/venue-radar/families/neuroscience.ics');
  assert.equal(await menu.locator('#feed-family option').count(), 9, 'Eight families after "Choose a field…"');
  await page.keyboard.press('Escape');

  // Phones: the banner wraps without horizontal overflow.
  for (const [width, height] of [[390, 844], [320, 700]]) {
    await page.setViewportSize({width, height});
    await page.goto(`${base}?after=pakdd-2027`);
    await freeze();
    assert(await banner.isVisible());
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `No overflow at ${width}px`);
  }
  await page.evaluate(() => localStorage.removeItem('venue-radar:starred'));
  await page.setViewportSize({width: 1440, height: 1000});
  console.log(`Plan B and shortlist passed: ${rows.length} Plan B venues for PAKDD 2027, paper routes only, no registered papers, share link, star these, both tabs, phones.`);
}
