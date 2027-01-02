import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {checkSubmissionBehavior} from './submission_behavior.mjs';
import {checkMobileCards} from './mobile_cards.mjs';
import {checkDynamicsNeuroscience} from './dynamics_neuroscience.mjs';
import {checkVenueFeatures} from './venue_features.mjs';
import {checkMoreFeatures} from './venue_more.mjs';
import {checkArchivalOption} from './archival_option.mjs';
import {checkFilterBar} from './filter_bar.mjs';
import {checkAboutVenue} from './about_venue.mjs';
import {checkHorizon} from './horizon.mjs';
import {checkProvenance} from './provenance.mjs';
import {checkFilterRail} from './filter_rail.mjs';
import {checkPhase3} from './phase3.mjs';
import {checkCityIndex} from './city_index.mjs';
import {checkPassedEstimates} from './passed_estimates.mjs';
import {checkPlanBAndShortlist} from './plan_b_shortlist.mjs';
import {checkReviewFixes} from './review_fixes.mjs';
import {checkRowTimeline} from './row_timeline.mjs';
import {checkSearch} from './search.mjs';
import {checkMapLoading} from './map_loading.mjs';
import {checkMovedEditions} from './moved_editions.mjs';
import {checkRadar, checkRadarPaths} from './radar.mjs';
import {checkMarksEverywhere, checkOneState, checkOpenedRow, checkPaperNotes, checkPhoneRows, checkRowDates, checkRowFit, checkRowLines} from './calmer_rows.mjs';
import {checkFiltersAnswer} from './filters_answer.mjs';
import {checkQuestion} from './question.mjs';
import {clearFilters, onlyOpen, openMap, showClosed, tokenColor} from './ui.mjs';

// Painted bounds avoid mistaking font line-box centering for optical alignment.
async function visibleCenter(locator) {
  const png = await locator.screenshot();
  const ratio = await locator.page().evaluate(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let top = canvas.height;
    let bottom = -1;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = 4 * (y * canvas.width + x);
        if (pixels[i + 3] > 128 && Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 245) {
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
    if (bottom < 0) throw new Error('Blank brand image or title');
    return (top + bottom + 1) / (2 * canvas.height);
  }, `data:image/png;base64,${png.toString('base64')}`);
  const box = await locator.boundingBox();
  return box.y + box.height * ratio;
}

const url = process.argv[2] || pathToFileURL(path.resolve('docs/index.html')).href;
const launch = {headless: true};
if (process.env.CHROME_BIN) launch.executablePath = process.env.CHROME_BIN;
const browser = await chromium.launch(launch);
const errors = [];
const fontRequests = [];
async function openPage() {
  const opened = await browser.newPage({viewport: {width: 1440, height: 1000}});
  opened.on('pageerror', error => errors.push(error.message));
  opened.on('request', request => {
    if (request.resourceType() === 'font' && !request.url().startsWith('data:')) fontRequests.push(request.url());
  });
  await opened.addInitScript(() => { Date.now = () => Date.parse('2026-10-06T12:00:00Z'); });
  // Local checks do not authenticate, create Discussions, or exercise Giscus.
  await opened.route('https://giscus.app/**', route => route.abort());
  // Nor do they send traffic statistics to Google Tag Manager.
  return opened;
}
const page = await openPage();
// Checks that start from their own page load run beside the main sequence,
// each lane in its own browser context (own storage, clock and viewport).
async function lane(...checks) {
  const own = await openPage();
  await own.goto(url);
  for (const check of checks) await check(own, url);
  await own.context().close();
}

try {
  const lanes = Promise.all([
    lane(checkVenueFeatures, checkMoreFeatures, checkArchivalOption, checkFilterBar, checkAboutVenue, checkFiltersAnswer),
    lane(checkHorizon, checkProvenance, checkFilterRail, checkPhase3, checkMovedEditions, checkRadarPaths, checkPassedEstimates),
    lane(checkMapLoading, checkCityIndex, checkPlanBAndShortlist, checkReviewFixes, checkRowTimeline, checkSearch, checkQuestion),
    lane(checkRowDates, checkMarksEverywhere, checkPaperNotes, checkOpenedRow, checkPhoneRows, checkRowFit, checkRowLines, checkOneState),
    lane(checkRadar),
  ]);
  lanes.catch(() => {});  // reported by the await below
  const output = process.env.SCREENSHOT_DIR;
  const widths = [1440, 1051, 1050, 768, 390, 320];
  if (output) await fs.mkdir(output, {recursive: true});
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  // ADR-057: Sora for the wordmark only, Inter for the interface, Geist Mono for countdowns.
  for (const family of ['Sora', 'Inter', 'Geist Mono']) {
    assert(await page.evaluate(name => [...document.fonts].some(font => font.family.replace(/"/g, '') === name && font.status === 'loaded'), family), `${family} must load`);
  }
  assert.match(await page.locator('h1').evaluate(title => getComputedStyle(title).fontFamily), /^Sora/);
  assert.equal(await page.locator('h1').evaluate(title => getComputedStyle(title).fontWeight), '600');
  assert.equal(await page.locator('h1').evaluate(title => getComputedStyle(title).fontSynthesis), 'none');
  assert(await page.locator('body, td').evaluateAll(elements => elements.every(element => getComputedStyle(element).fontFamily.startsWith('Inter'))));
  // The number keeps the countdown font (ADR-057); its unit and the word "Closed" are interface text.
  assert(await page.locator('.time-left b, .time-left small').evaluateAll(parts => parts.some(part => part.textContent === 'Closed') && parts.every(part =>
    getComputedStyle(part).fontFamily.startsWith(part.matches('small') || /^(Closed|\u2013)$/.test(part.textContent) ? 'Inter' : '"Geist Mono"'))));
  assert.equal(await page.title(), 'Venue Radar: ML, AI & Neuroscience Conference Deadlines');
  assert.equal(await page.locator('#tab-conferences').innerText(), 'Conferences & Map');
  assert.equal(await page.locator('.subhead').textContent(), 'Find where to submit next Conference deadlines for machine learning and AI, neuroscience, healthcare, complex systems, and control.');
  // In the deadline list only a name over 24 characters is smaller, to stay on one line (LONG_NAME in build_site.py).
  assert(await page.locator('td[data-label="Conference"] > a').evaluateAll(names =>
    names.length > 0 && names.every(name =>
      getComputedStyle(name).fontWeight === '600' &&
      getComputedStyle(name).fontSize === (name.closest('#panel-deadlines') && name.textContent.length > 24 ? '13px' : getComputedStyle(name.parentElement).fontSize)
    )), 'Conference names in both tables must be semibold at their existing size');
  for (const width of widths) {
    await page.setViewportSize({width, height: width > 760 ? 1000 : 844});
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    // ADR-058: from 1200px the rail shows the panel open; below it starts collapsed (ADR-049).
    assert.equal(await page.locator('#filter-details').evaluate(details => details.open), width >= 1200, `More filters state at ${width}px`);
    assert(await page.locator('#search').isVisible(), `Search always visible at ${width}px (ADR-049)`);
    assert(await page.locator('#clear-filters').isVisible());
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `Default layout must fit at ${width}px`);
    if (output) await page.screenshot({path: path.join(output, `default-filters-${width}.png`)});
  }
  await checkMobileCards(page, url, output);
  assert(await onlyOpen(page), 'Submission options must be selected on first load');
  // ADR-080: AISTATS is listed too, for papers registered in time; it is not counted as open.
  assert.equal(await page.locator('#result-count').textContent(), '173 open, and 1 for registered papers only');  // +44 related venues and ASLI (2026-10-31); +ECC/CVPR/ICASSP 2028 (2026-11-18)
  assert.equal(await page.locator('[data-deadline-group]:visible').count(), 174);
  assert.deepEqual(await page.locator('[data-deadline-group]:visible').evaluateAll(rows =>
    rows.filter(row => !['open', 'scheduled', 'opportunity', 'estimated'].includes(stateByRow.get(row).kind)).map(row => [row.dataset.edition, stateByRow.get(row).kind])), [['aistats-2027', 'registered']]);
  const repository = 'https://github.com/gon-uri/venue-radar';
  const shareLink = page.getByRole('link', {name: 'Share on X', exact: true});
  const shareUrl = new URL(await shareLink.getAttribute('href'));
  assert.equal(shareUrl.origin + shareUrl.pathname, 'https://x.com/intent/tweet');
  assert.equal(shareUrl.searchParams.get('url'), 'https://gon-uri.github.io/venue-radar/');
  assert.equal(shareUrl.searchParams.get('text'), 'Check out Venue Radar, a new conference calendar for ML, AI, neuroscience, and related fields. Search and filter submission deadlines, compare ICORE/CCF rankings, and check historical acceptance rates.');
  assert(shareUrl.searchParams.get('text').length + 24 <= 280);
  const starLink = page.getByRole('link', {name: 'Star the repo', exact: true});
  assert.equal(await starLink.getAttribute('href'), repository);
  for (const link of [shareLink, starLink]) {
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer');
    assert.equal(await link.locator('svg').count(), 1);
  }
  const faviconUrl = await page.locator('link[rel="icon"]').getAttribute('href');
  assert(faviconUrl.startsWith('data:image/svg+xml;base64,'));
  const faviconPixels = await page.evaluate(async src => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, 32, 32);
    const pixels = context.getImageData(0, 0, 32, 32).data;
    return {corner: [...pixels.slice(0, 4)], colored: [...pixels].filter((value, i) => i % 4 !== 3 && value < 200).length};
  }, faviconUrl);
  assert.equal(faviconPixels.corner[3], 0, 'The Ping tile favicon has rounded, transparent corners (ADR-057)');
  assert(faviconPixels.colored > 100, 'Ping tile favicon must render at browser-tab size');
  assert.equal(await page.getByRole('link', {name: 'Request a conference', exact: true}).getAttribute('href'), `${repository}/issues/new?template=conference-request.yml`);
  assert.equal(await page.getByRole('link', {name: 'GitHub discussions', exact: true}).getAttribute('href'), `${repository}/discussions`);
  assert.equal(await page.getByRole('link', {name: 'Find Venue Radar useful? Star the repository', exact: true}).getAttribute('href'), repository);
  assert.equal(await page.getByRole('link', {name: 'Code: MIT', exact: true}).getAttribute('href'), `${repository}/blob/main/LICENSE`);
  assert.equal(await page.getByRole('link', {name: 'Original content: CC BY 4.0', exact: true}).getAttribute('href'), `${repository}/blob/main/CONTENT-LICENSE.md`);
  assert.equal(await page.locator('footer .author').innerText(), 'Created and maintained by Gonzalo Uribarri.');
  assert(!(await page.locator('footer').innerText()).includes('Assistant Professor'));
  assert.equal(await page.getByRole('link', {name: 'University profile', exact: true}).getAttribute('href'), 'https://www.su.se/profiles/g/gour8957');
  assert.equal(await page.getByRole('heading', {name: 'On the map', exact: true}).count(), 0);
  assert.deepEqual((await page.locator('.header-actions > a, .calendar-menu > summary').allTextContents()).map(text => text.trim()), ['Share on X', 'Star the repo', 'Subscribe to calendar']);
  // The three pickers have no address until something is chosen (ADR-076).
  assert.equal(await page.locator('a[download]:not([href])').count(), 3);
  assert(await page.locator('a[download]:not([href])').evaluateAll(links => links.every(link => link.closest('[data-feed-actions]').hidden)));
  assert(await page.locator('a[download][href]').evaluateAll(links => links.length > 0 && links.every(link => {
    const path = link.getAttribute('href');
    return path.endsWith('.ics') && !path.startsWith('/') && !path.includes(':');
  })), 'Calendar downloads must resolve relative to the renamed project site');
  await page.evaluate(() => loadCommunityComments());
  const commentClient = page.locator('.giscus script');
  assert.equal(await commentClient.getAttribute('data-repo'), 'gon-uri/venue-radar');
  assert.equal(await commentClient.getAttribute('data-repo-id'), 'R_kgDOTQKmZg');
  assert.equal(await commentClient.getAttribute('data-category-id'), 'DIC_kwDOTQKmZs4DHLTi');
  assert.equal(await commentClient.getAttribute('data-mapping'), 'specific');
  assert.equal(await commentClient.getAttribute('data-term'), 'Venue Radar community');
  // ADR-073: every open step carries the same tag in the open colour.
  const openTags = page.locator('#deadlines-body .status-tag[data-kind="open"]');
  assert(await openTags.count() > 0 && (await openTags.allTextContents()).every(text => text === 'Open now'));
  assert.equal(await openTags.first().evaluate(tag => getComputedStyle(tag).color), await tokenColor(page, '--open'));
  await checkSubmissionBehavior(page);
  // ADR-049 bar interactions apply below the 1200px rail (ADR-058).
  await page.setViewportSize({width: 1180, height: 1000});
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  const filterSummary = page.locator('#filter-details > summary');
  assert(!(await page.locator('#filter-details').evaluate(details => details.open)));
  assert(await page.locator('#clear-filters').isVisible());
  assert.equal(await filterSummary.locator('span:nth-child(2)').innerText(), 'More filters');
  assert(await filterSummary.locator('#filter-count').isHidden(), 'No active-filter badge by default');
  assert.equal(await page.locator('.filter-disclosure-icon').getAttribute('aria-hidden'), 'true');
  assert.equal(await page.locator('input:not(#starred-only):not(#search):not(#city-filter), select').evaluateAll(controls => controls.filter(control => !control.closest('#filter-details, #calendar-menu, #question')).length), 0);
  assert(await page.locator('#clear-filters').evaluate(button => !button.closest('#filter-details') && !!button.closest('.filter-section')));
  // ADR-073: one toolbar line; one control lists or hides closed editions.
  assert.equal(await page.locator('.tab-toolbar > :visible').evaluateAll(items => new Set(items.map(item => {
    const box = item.getBoundingClientRect();
    return Math.round((box.top + box.bottom) / 4);
  })).size), 1, 'The toolbar takes one line');
  assert.match(await page.locator('#show-hidden').innerText(), /^Show \d+ closed$/);
  await page.locator('#show-hidden').click();
  assert.equal(await page.locator('#show-hidden').innerText(), 'Hide closed');
  await page.locator('#show-hidden').click();
  // ADR-082: the question comes first above the list, the counter last; the two pages are in the head.
  const middle = async locator => { const box = await locator.boundingBox(); return [box.x, box.x + box.width, box.y + box.height / 2]; };
  const [[, askRight, askY], [counterLeft, , counterY]] = [await middle(page.locator('#question')), await middle(page.locator('#show-hidden'))];
  assert(counterLeft > askRight && Math.abs(counterY - askY) < 2);
  const [[, brandRight, brandY], [tabsLeft, tabsRight, tabsY], [actionsLeft, , actionsY]] = [await middle(page.locator('.brand-line')), await middle(page.locator('.table-tabs')), await middle(page.locator('.header-actions'))];
  assert(brandRight < tabsLeft && tabsRight < actionsLeft && Math.abs(brandY - tabsY) < 2 && Math.abs(actionsY - tabsY) < 2, 'The head is one line');
  await filterSummary.click();
  assert.notEqual(await page.locator('.filter-disclosure-icon').evaluate(icon => getComputedStyle(icon).transform), 'none');
  await filterSummary.focus();
  await page.keyboard.press('Enter');
  assert(!(await page.locator('#filter-details').evaluate(details => details.open)));
  await page.keyboard.press('Enter');
  assert(await page.locator('#filter-details').evaluate(details => details.open));
  assert.equal(await page.getByRole('link', {name: 'ICORE Rank', exact: true}).getAttribute('href'), 'https://portal.core.edu.au/conf-ranks/');
  const ccfPage = 'https://www.ccf.org.cn/Academic_Evaluation/By_category/2026-03-31/870181.shtml';
  assert.equal(await page.getByRole('link', {name: 'CCF Rank', exact: true}).getAttribute('href'), ccfPage);
  assert(await page.locator('.rank-link-ccf').evaluateAll(links => links.every(link => link.href === 'https://www.ccf.org.cn/Academic_Evaluation/By_category/2026-03-31/870181.shtml')));
  assert.equal(await page.locator('#calendar-menu a', {hasText: 'Recent deadline changes'}).getAttribute('href'), 'changes/');
  assert(await page.locator('header').evaluate(header => header.querySelector('.calendar-action').getBoundingClientRect().right > header.querySelector('.brand-line').getBoundingClientRect().right));
  assert.equal(await page.locator('.brand-mark').evaluate(mark => Math.round(mark.getBoundingClientRect().width)), 40);
  assert.equal(await page.locator('h1').evaluate(title => getComputedStyle(title).fontSize), '28px');
  assert.notEqual(await page.locator('#tab-deadlines').evaluate(tab => getComputedStyle(tab).backgroundColor), await page.locator('#tab-conferences').evaluate(tab => getComputedStyle(tab).backgroundColor));
  assert((await page.locator('.topic-filter').boundingBox()).width <= 360);
  assert.equal(await page.locator('.topic-filter > legend').innerText(), 'Topics & Subtopics');
  assert.deepEqual(await page.locator('.topic-family summary label > span:not(.facet-n)').allTextContents(), [
    'ML & Data Science', 'NLP, Agents & Retrieval', 'Vision & Multimedia',
    'RL, Robotics & Control', 'Complex Systems, Time Series & Signals',
    'Healthcare & Biometrics', 'Neuroscience & Neurotechnology',
    'Responsible & Trustworthy AI',
  ]);
  assert(await page.locator('.topic-family > summary').evaluateAll(summaries => summaries.every(summary => getComputedStyle(summary).display === 'flex' && getComputedStyle(summary, '::marker').content !== 'normal' && summary.title === 'Expand or collapse subtopics')));
  assert.equal(await page.locator('#time-series-shortcut').count(), 0);
  assert(await page.locator('.topic-tree').evaluate(tree => tree.scrollHeight <= tree.clientHeight), 'All eight collapsed families must fit without scrolling');
  const familyChevron = async () => {
    const summary = page.locator('.topic-family summary').first();
    const box = await summary.boundingBox();
    await summary.click({position: {x: box.width - 9, y: box.height / 2}});
  };
  // ADR-066: one chevron on the right is the expand target (no left marker).
  await familyChevron();
  assert(await page.locator('.topic-tree').evaluate(tree => tree.scrollHeight > tree.clientHeight), 'Expanded subtopics must scroll within the box');
  await familyChevron();
  // ADR-049: search sits in the always-visible bar above More filters.
  const searchBox = await page.locator('#search').boundingBox();
  // On the line of "More filters" on a tablet with the radar (ADR-083), above it elsewhere.
  const panelTop = (await page.locator('.filter-content').boundingBox()).y;
  assert(searchBox.y + searchBox.height <= panelTop, 'Search sits above the filters of the panel');
  assert(await page.locator('#search').evaluate(input => !input.closest('#filter-details') && !!input.closest('.quick-bar')));
  assert.deepEqual(await page.locator('[data-filter-group="size"]').evaluateAll(inputs => inputs.map(i => i.value)), ['s', 'm', 'l', 'xl', 'xxl']);
  assert.equal(await page.locator('#panel-deadlines .row-calendar-button').count(), 0);
  await page.locator('#search').fill('mlsys');
  await page.locator('[data-filter-group="size"][value="L" i]').check();
  await filterSummary.click();
  await showClosed(page, true);
  await page.locator('#clear-filters').click();
  assert(!(await page.locator('#filter-details').evaluate(details => details.open)), 'Clear filters must not open the collapsed panel');
  assert.equal(await page.locator('#search').inputValue(), '');
  assert.equal(await page.locator('[data-filter-group]:checked, [data-family-toggle]:checked').count(), 0);
  assert(await onlyOpen(page), 'Clear filters returns to the default list of open editions (ADR-073)');
  assert(await page.locator('#search').evaluate(input => document.activeElement === input), 'Clear filters returns focus to the always-visible search');
  await showClosed(page, true);
  await filterSummary.click();
  // ADR-080: an official day without an hour says so beside the day, and only its days are counted.
  const sysid = page.locator('[data-deadline-group][data-edition="ifac-sysid-2027"]');
  const noHour = sysid.locator('[data-next-when] .no-hour');
  assert(await noHour.isVisible());
  assert.equal(await sysid.locator('[data-next-when]').innerText(), 'Sun, Oct 11 no hour given');
  assert.match(await noHour.getAttribute('title'), /exact hour\/timezone unannounced/);
  assert.match(await sysid.locator('[data-deadline-row][data-summary] time').getAttribute('title'), /exact hour\/timezone unannounced/);
  assert.equal(await sysid.locator('[data-time-left]').innerText(), '5 days');
  assert(await sysid.locator('[data-own-clock]').isHidden(), 'No hour, so none on the clock of the reader');
  await sysid.locator('.deadline-toggle').click();
  assert(await noHour.isVisible());
  await sysid.locator('.deadline-toggle').click();
  const when = id => page.locator(`[data-deadline-group][data-edition="${id}"] [data-next-when]`).innerText();
  assert.equal(await when('aistats-2027'), 'Tue, Oct 6 23:59 AoE');
  assert.match(await when('uai-2027'), /^Around Feb 25, 2027\s+Feb 4 – Mar 11$/);
  await page.evaluate(() => {
    Date.now = () => Date.parse('2027-06-01T12:00:00Z');
    applyFilters();
  });
  assert.equal(await when('ifac-sysid-2027'), 'Wed, Jul 7');
  assert((await sysid.locator('[data-label="Next milestone"]').innerText()).includes('Conference starts'));
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-10-06T12:00:00Z');
    applyFilters();
  });
  assert(await noHour.isVisible());
  const toggle = page.locator('[data-deadline-group]:visible .deadline-toggle').first();
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  await toggle.click();
  await filterSummary.click();
  await showClosed(page, false);
  // A listed row may be for registered papers only (ADR-080), so the state is checked too.
  for (const [date, id, expected] of [
    ['2026-10-07', 'www-2027', 'open'],
    ['2026-10-13', 'naacl-2027', 'opportunity'],  // Independent industry routes do not use ARR.
    ['2026-10-13', 'coling-2027', 'opportunity'],
    ['2026-11-14', 'naacl-2027', 'closed'],
    // Industry track moved from Nov 30 to Dec 7 AoE (deadline watch 2026-11-30).
    ['2026-12-07', 'coling-2027', 'opportunity'],
    ['2026-12-08', 'coling-2027', 'closed'],
    ['2026-10-20', 'ecir-2027', 'opportunity'],
    ['2026-11-03', 'ecir-2027', 'closed'],
    ['2026-12-05', 'rss-2027', 'closed'],  // Its second stage, 133 days later, is for invited authors.
  ]) {
    await page.evaluate(date => {
      Date.now = () => Date.parse(`${date}T12:00:00Z`);
      applyFilters();
    }, date);
    const row = page.locator(`[data-deadline-group][data-edition="${id}"]`);
    assert.equal(await row.evaluate(row => stateByRow.get(row).kind), expected, `${id} eligibility on ${date}`);
    assert.equal(await row.isVisible(), expected !== 'closed', `${id} on ${date}`);
  }
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-10-06T12:00:00Z');
    applyFilters();
  });
  const opportunities = await page.locator('[data-deadline-group]:visible').evaluateAll(rows => rows.filter(r => stateByRow.get(r).kind !== 'registered').map(r => r.dataset.edition));
  assert(!opportunities.includes('acc-2027'));
  assert(opportunities.includes('ieee-cdc-2027'));
  assert(opportunities.includes('netsci-2027'));
  assert(opportunities.includes('aamas-2027'), 'Blue Sky Ideas remains a distinct submission opportunity');
  assert(opportunities.includes('automl-2027'));
  assert(opportunities.includes('probml-2027'));
  assert(opportunities.includes('mlsys-2027'));
  for (const id of ['corl-2026', 'log-2026', 'satml-2027', 'wacv-2027', 'bmvc-2026', '3dv-2027', 'acm-mm-2026']) assert(!opportunities.includes(id));
  for (const id of ['eurogp-2027', 'kr-2027', 'icaps-2027', 'cvpr-2027', 'eccv-2028', 'euvip-2027', 'fg-2027', 'iccv-2027', 'icmr-2027', 'ijcb-2027', 'acm-mm-2027']) assert(opportunities.includes(id));
  // ADR-080: the note beside the step says which papers it is still for; none means all.
  const papersNote = id => page.locator(`[data-deadline-group][data-edition="${id}"] [data-papers-note]:visible`).allInnerTexts();
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-07-01T12:00:00Z');
    applyFilters();
  });
  assert(await page.locator('[data-deadline-group][data-edition="wacv-2027"]').isVisible(), 'WACV round 2 survives the closed first round');
  assert.deepEqual(await papersNote('wacv-2027'), []);
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-08-23T12:00:00Z');
    applyFilters();
  });
  assert.deepEqual(await papersNote('wacv-2027'), ['Registered papers only'], 'WACV round 2 enrollment gates its later paper cutoff');
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-08-29T12:00:00Z');
    applyFilters();
  });
  assert(!(await page.locator('[data-deadline-group][data-edition="wacv-2027"]').isVisible()), 'WACV closes with its last paper cutoff');
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-10-20T12:00:00Z');
    applyFilters();
  });
  // MLSys opens Oct 19, 20:00 UTC (CFP and OpenReview).
  assert.equal(await page.locator('[data-edition="mlsys-2027"] [data-submission-status]').getAttribute('data-kind'), 'open');
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-11-06T12:00:00Z');
    applyFilters();
  });
  assert.deepEqual(await papersNote('aamas-2027'), ['Registered papers only'], 'Expired Blue Sky registration closes its paper route to new papers');
  await page.evaluate(() => {
    Date.now = () => Date.parse('2027-02-10T12:00:00Z');
    applyFilters();
  });
  assert.deepEqual(await papersNote('interspeech-2027'), ['Main papers closed'], 'Show & Tell remains after main papers close');
  await page.evaluate(() => {
    Date.now = () => Date.parse('2027-03-11T12:00:00Z');
    applyFilters();
  });
  assert(!(await page.locator('[data-deadline-group][data-edition="interspeech-2027"]').isVisible()), 'Paper updates and camera-ready do not reopen submissions');
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-10-06T12:00:00Z');
    applyFilters();
  });
  await filterSummary.click();

  await openMap(page);
  assert(!(await page.locator('#show-hidden').isVisible()));
  assert.equal(await page.locator('#map-count').innerText(), '155 confirmed on the map');  // 2026-11-14: ACM MM 2027 (Hong Kong), ISWC 2027 (new Montevideo marker) and ICMLA 2027 (new Miami marker) are confirmed.
  assert.equal(await page.locator('.city-marker').count(), 117);
  assert.equal(await page.locator('#panel-conferences [data-submission-status]').count(), 0);
  await page.locator('#conference-map').scrollIntoViewIfNeeded();
  const montreal = page.locator('.city-marker[title^="Montreal"]');
  await montreal.focus();
  await page.keyboard.press('Enter');
  assert.match(await page.locator('.city-popup').innerText(), /AISTATS 2027/);
  await page.locator('.leaflet-popup-close-button').click();
  await page.locator('.map-city-link').filter({hasText: 'Montreal'}).click();
  await page.locator('.leaflet-popup-close-button').click();
  await montreal.hover();
  assert.match(await page.locator('.city-popup').innerText(), /COSYNE 2027/);

  await clearFilters(page);

  await page.locator('#search').fill('graph kernels');
  const logConference = page.locator('#upcoming-conferences-body [data-edition="log-2026"]');
  assert(await logConference.isVisible(), 'Search must include the sourced scope summary');
  // Its four topics, the one that answers first; then the word found in its description only (ADR-081).
  assert.equal(await logConference.locator('[data-label="Topics"] .tag[data-topic]').count(), 4);
  assert.deepEqual((await logConference.locator('[data-label="Topics"] .tag').allInnerTexts()).filter(Boolean).slice(0, 2), ['Graphs & graph learning', 'mentions “kernels”']);
  // Plurals match singulars (ADR-069): LoG, plus kernel methods at ESANN and S+SSPR.
  assert.equal(await page.locator('.city-marker').count(), 3, 'Scope search must also filter the map');
  await page.locator('#tab-deadlines').click();
  assert(await page.locator('[data-deadline-group][data-edition="log-2026"]').isVisible());
  await clearFilters(page);
  // Conferences rows reuse the deadline row's text prefix, so milestone labels
  // stay searchable on Upcoming Deadlines only, as before the deduplication.
  await page.locator('#search').fill('registered abstracts only');
  assert(await page.locator('[data-deadline-group][data-edition="aamas-2027"]').isVisible());
  await openMap(page);
  assert(!(await page.locator('#upcoming-conferences-body [data-edition="aamas-2027"]').isVisible()));
  await page.locator('#search').fill('autonomous agents');
  assert(await page.locator('#upcoming-conferences-body [data-edition="aamas-2027"]').isVisible());
  await page.locator('#tab-deadlines').click();
  await clearFilters(page);
  const probabilityInput = page.locator('[data-topic-family][value="probabilistic-causal-uncertainty-ml"]');
  await probabilityInput.evaluate(input => input.closest('details').open = true);
  await probabilityInput.check();
  const automlDeadline = page.locator('[data-deadline-group][data-edition="automl-2027"]');
  assert(await automlDeadline.isVisible(), 'Additional curated tags must participate in topic filtering');
  // The chosen topic is not one of the four shown, so it is added in front (ADR-081).
  assert.deepEqual([await automlDeadline.locator('[data-label="Topics"] .tag').count(), await automlDeadline.locator('[data-label="Topics"] .tag').first().getAttribute('data-topic')],
    [5, 'probabilistic-causal-uncertainty-ml']);
  await openMap(page);
  assert(await page.locator('#upcoming-conferences-body [data-edition="automl-2027"]').isVisible());
  await clearFilters(page);
  await probabilityInput.evaluate(input => input.closest('details').open = false);
  await page.locator('#search').fill('bayesian optimization');
  assert(await page.locator('#upcoming-conferences-body [data-edition="automl-2027"]').isVisible());
  await clearFilters(page);

  await page.locator('[data-filter-group="ccf"][value="B"]').check();
  const ccfMatches = page.locator('#upcoming-conferences-body [data-conference-row]:visible');
  assert(await ccfMatches.evaluateAll(rows => rows.length > 0 && rows.every(row => row.dataset.ccf === 'B')));
  assert((await page.locator('.city-marker').count()) > 0 && (await page.locator('.city-marker').count()) < 80);
  await page.locator('[data-filter-group="icore"][value="Unranked"]').check();
  assert(await ccfMatches.evaluateAll(rows => rows.length > 0 && rows.every(row => row.dataset.ccf === 'B' && row.dataset.icore === 'Unranked')));
  assert(await ccfMatches.evaluateAll(rows => rows.some(row => row.dataset.edition === 'icassp-2027')));
  await page.locator('#tab-deadlines').click();
  assert(await page.locator('[data-deadline-group]:visible').evaluateAll(rows => rows.length > 0 && rows.every(row => row.dataset.ccf === 'B' && row.dataset.icore === 'Unranked')));
  await clearFilters(page);
  await page.locator('[data-filter-group="ccf"][value="Unranked"]').check();
  assert(await page.locator('[data-deadline-group]:visible').evaluateAll(rows => rows.length > 0 && rows.every(row => row.dataset.ccf === 'Unranked')));
  await clearFilters(page);
  await openMap(page);
  for (const [family, topic, expected] of [
    ['ml-ai', 'evolutionary-computation-optimization', 'gecco-2027'],
    ['neuroscience', 'cognitive-science-computational-cognition', 'cogsci-2027'],
    ['ml-ai', 'ml-systems-infrastructure', 'mlsys-2027'],
    ['ml-ai', 'knowledge-representation-reasoning', 'kr-2027'],
    ['rl-control', 'planning-search', 'icaps-2027'],
    ['signals-vision', 'computer-graphics-visualization', 'acm-siggraph-2027'],
    ['signals-vision', 'multimedia-learning-retrieval', 'icmr-2027'],
    ['healthcare', 'biometrics-human-sensing', 'fg-2027'],
    ['healthcare', 'biometrics-human-sensing', 'ijcb-2027'],
    ['language-agents-retrieval', 'autonomous-agents-multiagent-systems', 'aamas-2027'],
    ['language-agents-retrieval', 'llm-agents-tool-use', 'colm-2027'],
    ['language-agents-retrieval', 'information-retrieval-search', 'sigir-2027'],
    ['language-agents-retrieval', 'recommender-systems', 'recsys-2027'],
    ['dynamics-control', 'graphs-graph-learning', 'log-2026'],
  ]) {
    const disclosure = page.locator('.topic-family').filter({has: page.locator(`[data-family-toggle="${family}"]`)});
    await disclosure.evaluate(details => details.open = true);
    await page.locator(`[data-topic-family="${family}"][value="${topic}"]`).check();
    assert(await page.locator(`#upcoming-conferences-body [data-edition="${expected}"]`).isVisible(), `${topic} must include ${expected}`);
    await clearFilters(page);
    await disclosure.evaluate(details => details.open = false);
  }
  const familySummary = page.locator('.topic-family summary').first();
  await familySummary.focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-topic-family="ml-ai"]').first().check();
  assert(await page.locator('[data-family-toggle="ml-ai"]').evaluate(input => input.indeterminate));
  await clearFilters(page);
  await familySummary.focus();
  await page.keyboard.press('Enter');
  await page.locator('[data-family-toggle="dynamics-control"]').check();
  await page.locator('[data-family-toggle="ml-ai"]').check();
  await page.locator('#topic-match').selectOption('all');
  const intersection = await page.locator('#upcoming-conferences-body [data-conference-row]:visible').evaluateAll(rows => rows.map(r => r.dataset.edition));
  assert(intersection.includes('log-2026'));
  assert(!intersection.includes('l4dc-2027'));
  assert(!intersection.includes('netsci-2027'));
  await clearFilters(page);
  await page.locator('[data-family-toggle="ml-ai"]').check();
  assert(!(await page.locator('#upcoming-conferences-body [data-edition="miccai-2027"]').isVisible()));
  await clearFilters(page);
  const machineLearning = page.locator('[data-topic-family="ml-ai"][value="deep-representation-learning"]');
  await machineLearning.evaluate(input => input.closest('details').open = true);
  await machineLearning.check();
  assert(await page.locator('#upcoming-conferences-body [data-edition="miccai-2027"]').isVisible());
  await clearFilters(page);
  await machineLearning.evaluate(input => input.closest('details').open = false);
  const timeSeriesInput = page.locator('[data-topic-family="dynamics-control"][value="time-series-sequential-data"]');
  await timeSeriesInput.evaluate(input => input.closest('details').open = true);
  await timeSeriesInput.check();
  for (const id of ['itise-2027', 'fmts-neurips-2026', 'recsys-2027']) {
    assert(await page.locator(`#upcoming-conferences-body [data-edition="${id}"]`).isVisible());
  }
  assert(!(await page.locator('#upcoming-conferences-body [data-edition="acl-2027"]').isVisible()));
  await clearFilters(page);
  assert(!(await timeSeriesInput.isChecked()));
  await timeSeriesInput.evaluate(input => input.closest('details').open = false);
  await page.locator('#search').fill('no-such-conference-xyz');
  assert.equal(await page.locator('.city-marker').count(), 0);
  assert(await page.locator('#map-empty').isVisible());
  await clearFilters(page);

  if (output) {
    const iconPreview = await browser.newPage({viewport: {width: 200, height: 96}});
    await iconPreview.setContent(`<body style="margin:0;display:flex;align-items:center;gap:16px;background:white;height:96px;padding:0 12px;box-sizing:border-box"><img src="${faviconUrl}" width="16" height="16"><img src="${faviconUrl}" width="32" height="32"><img src="${faviconUrl}" width="64" height="64"></body>`);
    await iconPreview.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
    await iconPreview.screenshot({path: path.join(output, 'favicon-sizes.png')});
    await iconPreview.close();
  }
  await page.getByRole('button', {name: 'Reset world view'}).click();
  await filterSummary.click();
  for (const width of widths) {
    await page.setViewportSize({width, height: width > 760 ? 1000 : 844});
    await page.evaluate(() => scrollTo(0, 0));
    assert.equal(await page.locator('.brand-mark').evaluate(mark => Math.round(mark.getBoundingClientRect().width)), width > 979 ? 40 : width > 760 ? 34 : 32);  // ADR-082: tablets keep one line
    assert.equal(await page.locator('h1').evaluate(title => getComputedStyle(title).fontSize), width > 979 ? '28px' : width > 760 && width < 800 ? '20px' : '22px');
    assert(await page.locator('.brand-line').evaluate(brand => {
      const title = brand.querySelector('h1');
      const range = document.createRange();
      range.selectNodeContents(title);
      const text = range.getBoundingClientRect();
      const container = brand.getBoundingClientRect();
      const logo = brand.querySelector('.brand-mark').getBoundingClientRect();
      return text.left >= logo.right && text.right <= container.right && text.top >= container.top && text.bottom <= container.bottom;
    }), `Enlarged brand must fit at ${width}px`);
    const logoCenter = await visibleCenter(page.locator('.brand-mark'));
    const titleCenter = await visibleCenter(page.locator('h1'));
    assert(Math.abs(titleCenter - logoCenter) < 2, `Visible logo and title centers must align at ${width}px`);
    assert(await page.locator('.subhead').evaluate(subtitle => {
      const range = document.createRange();
      range.selectNodeContents(subtitle);
      const box = subtitle.getBoundingClientRect();
      const brand = document.querySelector('.brand-line').getBoundingClientRect();
      if (innerWidth < 1200) return box.width <= 1;  // narrow heads keep it for screen readers only (ADR-073, ADR-082)
      return box.left >= brand.right && [...range.getClientRects()].filter(text => text.width > 1).every(text =>
        text.left >= box.left && text.right <= box.right &&
        text.top >= box.top && text.bottom <= box.bottom);
    }), `The introduction must fit beside the name at ${width}px`);
    if (output && (width === 1440 || width === 320)) {
      await page.locator('.brand-line').screenshot({path: path.join(output, `brand-${width}.png`)});
    }
    await page.waitForFunction(() => conferenceMap.getSize().x === document.querySelector('#conference-map').clientWidth);
    await page.waitForFunction(() => conferenceMap.getBounds().getEast() - conferenceMap.getBounds().getWest() > 330);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `Map overflow at ${width}px`);
    assert(await page.locator('td[data-label="Conference"] > a:visible').evaluateAll(names => names.every(name => {
      const range = document.createRange();
      range.selectNodeContents(name);
      const cell = name.closest('td').getBoundingClientRect();
      return [...range.getClientRects()].every(text =>
        text.left >= cell.left && text.right <= cell.right &&
        text.top >= cell.top && text.bottom <= cell.bottom);
    })), `Conference table names must fit their cells at ${width}px`);
    assert(await page.locator('.leaflet-overlay-pane svg path').count() > 0);
    if (width > 760) {
      assert(await page.locator('th:visible').evaluateAll(headings => headings.every(heading => {
        const range = document.createRange();
        range.selectNodeContents(heading);
        const text = range.getBoundingClientRect();
        const cell = heading.getBoundingClientRect();
        return text.left >= cell.left - 1 && text.right <= cell.right + 1;
      })), `Conference header overlap at ${width}px`);
    }
    if (output) {
      await page.locator('#conference-map').scrollIntoViewIfNeeded();
      await page.screenshot({path: path.join(output, `map-${width}.png`)});
    }
    await page.locator('#tab-deadlines').click();
    await showClosed(page, false);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `Deadline overflow at ${width}px`);
    assert(await page.locator('td[data-label="Conference"] > a:visible').evaluateAll(names => names.every(name => {
      const range = document.createRange();
      range.selectNodeContents(name);
      const cell = name.closest('td').getBoundingClientRect();
      return [...range.getClientRects()].every(text =>
        text.left >= cell.left && text.right <= cell.right &&
        text.top >= cell.top && text.bottom <= cell.bottom);
    })), `Deadline table names must fit their cells at ${width}px`);
    assert(await noHour.isVisible());
    assert(await noHour.evaluate(note => {
      const range = document.createRange();
      range.selectNodeContents(note);
      const text = range.getBoundingClientRect();
      const cell = note.closest('td').getBoundingClientRect();
      return text.left >= cell.left && text.right <= cell.right;
    }), `"no hour given" must fit its cell at ${width}px`);
    if (width > 760) {
      // The chevron column's heading is for screen readers only (ADR-068).
      assert(await page.locator('th:visible:not(.toggle-col)').evaluateAll(headings => headings.every(heading => {
        const range = document.createRange();
        range.selectNodeContents(heading);
        const text = range.getBoundingClientRect();
        const cell = heading.getBoundingClientRect();
        return text.left >= cell.left - 1 && text.right <= cell.right + 1;
      })), `Deadline header overlap at ${width}px`);
    }
    if (output) {
      if (width === 1440) {
        await page.locator('[data-deadline-group][data-edition="cosyne-2027"]').screenshot({path: path.join(output, 'open-abstract-status.png')});
        await page.locator('[data-deadline-group][data-edition="isbi-2027"]').screenshot({path: path.join(output, 'open-paper-status.png')});
        for (const id of ['aamas-2027', 'mlsys-2027', 'ida-2027']) {
          await page.locator(`[data-deadline-group][data-edition="${id}"]`).screenshot({path: path.join(output, `submission-${id}.png`)});
        }
      }
      if (width === 1440 || width === 320) await sysid.screenshot({path: path.join(output, `no-hour-${width}.png`)});
      await page.evaluate(() => scrollTo(0, 0));
      await page.screenshot({path: path.join(output, `deadlines-${width}.png`)});
    }
    if (width >= 1200) {
      // ADR-058: the rail shows the panel open, with no summary and no chips.
      await showClosed(page, true);
      assert(await page.locator('#filter-details').evaluate(details => details.open), `Rail shows filters at ${width}px`);
      assert(await filterSummary.isHidden() && await page.locator('.qb-chips').isHidden(), `Rail hides the summary and chips at ${width}px`);
      assert(await page.locator('#search').isVisible() && await page.locator('#clear-filters').isVisible());
      assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `Rail overflow at ${width}px`);
      if (output) await page.screenshot({path: path.join(output, `filters-${width}.png`)});
      await openMap(page);
    } else {
      await showClosed(page, true);
      assert(!(await page.locator('#filter-details').evaluate(details => details.open)));
      assert(await page.locator('#show-hidden').isVisible());
      assert(await page.locator('#clear-filters').isVisible());
      await filterSummary.click();
      assert(await page.locator('#clear-filters').isVisible());
      // On the smallest phones the longest name takes two lines; it never runs into its number.
      assert(await page.locator('.topic-family summary label > span:not(.facet-n)').evaluateAll((labels, lines) => labels.every(label => {
        const range = document.createRange();
        range.selectNodeContents(label);
        const rects = [...range.getClientRects()];
        return rects.length <= lines && rects.every(rect => rect.right <= label.nextElementSibling.getBoundingClientRect().left);
      }), width <= 360 ? 2 : 1), `Topic family labels fit beside their number at ${width}px`);
      const headingBox = await filterSummary.boundingBox();
      const clearBox = await page.locator('#clear-filters').boundingBox();
      assert(Math.abs(headingBox.y + headingBox.height / 2 - clearBox.y - clearBox.height / 2) < 1, `Disclosure and Clear filters must align at ${width}px`);
      assert(headingBox.x + headingBox.width < clearBox.x, `Clear filters must not overlap the heading at ${width}px`);
      assert(await page.locator('.topic-tree').evaluate(tree => tree.scrollHeight <= tree.clientHeight), `All eight collapsed families must fit at ${width}px`);
      assert(await page.locator('.header-actions > a, .calendar-menu > summary').evaluateAll(links => links.every(link => {
        const box = link.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth;
      })), `Header actions must fit at ${width}px`);
      assert(await page.locator('.header-actions').evaluate(actions => {
        const links = [...actions.querySelectorAll(':scope > a, .calendar-menu > summary')].map(link => link.getBoundingClientRect());
        return links.at(-1).right >= Math.max(...links.map(link => link.right)) - 1 &&
          (innerWidth <= 760 || links.every(link => Math.abs(link.top - links[0].top) < 1));
      }), `Calendar menu must be rightmost and desktop buttons aligned at ${width}px`);
      assert(await page.locator('.table-tabs button').evaluateAll(tabs => tabs.every(tab => {
        const range = document.createRange();
        range.selectNodeContents(tab);
        const text = range.getBoundingClientRect();
        const box = tab.getBoundingClientRect();
        return text.left >= box.left && text.right <= box.right && text.top >= box.top && text.bottom <= box.bottom;
      })), `Tab labels must fit at ${width}px`);
      if (output) await page.locator('header').screenshot({path: path.join(output, `header-${width}.png`)});
      assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `Expanded filter overflow at ${width}px`);
      assert(await page.locator('.quick-bar #search, .quick-bar .chip').evaluateAll(items => items.every(item => {
        const box = item.getBoundingClientRect();
        return box.left >= 0 && (box.right <= innerWidth || item.closest('.qb-chips').scrollWidth > item.closest('.qb-chips').clientWidth);
      })), `Filter bar fits (phones scroll the chip row) at ${width}px`);
      if (output) await page.screenshot({path: path.join(output, `filters-${width}.png`)});
      if (width <= 760) await page.keyboard.press('Escape');  // ADR-059: the phone sheet closes with Escape
      else await filterSummary.click();
      await openMap(page);
    }
  }
  await checkDynamicsNeuroscience(page);
  await lanes;
  assert.deepEqual(fontRequests, [], 'Embedded fonts must not require a network request');
  // ADR-067: light by default even on a dark OS; the designed dark tokens apply on request.
  await page.emulateMedia({colorScheme: 'dark'});
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(247, 251, 251)');
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  assert.deepEqual(await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.body).color]),
    ['rgb(16, 28, 31)', 'rgb(231, 238, 239)']);
  assert.equal(await page.locator('.calendar-button').evaluate(button => getComputedStyle(button).color), 'rgb(0, 30, 32)');
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await page.emulateMedia({colorScheme: 'light'});
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(247, 251, 251)');
  assert.deepEqual(errors, []);
  console.log(`Browser smoke passed: ${opportunities.length} opportunities, ${intersection.length} cross-family matches; ${widths.join('/')}px.`);
} finally {
  await browser.close();
}
