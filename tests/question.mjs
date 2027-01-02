import assert from 'node:assert/strict';
import {openMap} from './ui.mjs';

// Regressions for ADR-082: "I have a … ready …" above the list. Every listed venue
// takes that kind of submission on that day, every row says how well the day fits, and
// the address, Back and the other parts of the page follow. The rules themselves are
// tested in tests/js/question.test.mjs, a Plan B in tests/plan_b_shortlist.mjs.
export async function checkQuestion(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const START = '2026-11-25T12:00:00Z';
  // A reader in Stockholm, whatever the clock of the computer that runs the suite.
  const context = await page.context().browser().newContext({viewport: {width: 1440, height: 900}, timezoneId: 'Europe/Stockholm', locale: 'en-US'});
  const errors = [];
  const own = await context.newPage();
  own.on('pageerror', (error) => errors.push(error.message));
  await own.route('https://giscus.app/**', (route) => route.abort());
  await own.addInitScript((start) => { Date.now = () => Date.parse(window.testClock || start); }, START);
  const open = (end = '') => own.goto(base + end).then(() => own.evaluate(() => document.fonts.ready.then(() => true)));
  const kind = own.locator('#ask-kind');
  const day = own.locator('#ask-day');
  const field = own.locator('#ask-date');
  const counter = own.locator('#result-count');
  const others = own.locator('#show-hidden');
  const row = (edition) => own.locator(`[data-deadline-group][data-edition="${edition}"]`);
  const listed = () => own.$$eval('#deadlines-body > tr:not([hidden])', (rows) => rows.map((item) => item.dataset.edition));
  const sentence = () => own.$$eval('#question > [data-article], #question > span:not(.ask-menu), #question .ask-menu > span', (parts) => parts.map((part) => part.textContent).join(' '));
  const query = () => own.evaluate(() => location.search);

  // ---- Without a question nothing is new: today's list, no answers, the plain address.
  await open();
  assert.equal(await sentence(), 'I have a submission ready now');
  assert.equal(await own.locator('[data-spare]:visible').count(), 0);
  assert.equal(await query(), '');
  const everything = await listed();
  assert.equal(await own.locator('#clear-filters').isDisabled(), true);
  // Listeners hear one group with two named menus.
  assert.equal(await own.getByRole('group', {name: 'What you want to submit, and when it is ready'}).locator('select').count(), 2);
  assert.deepEqual(await own.locator('#question select').evaluateAll((menus) => menus.map((menu) => menu.getAttribute('aria-label'))), ['Kind of work', 'Ready when']);

  // ---- The list against the same question asked of the stored dates in other words.
  const wrongRows = () => own.evaluate(() => {
    const types = {full: ['full_paper', 'regular_paper', 'journal_paper'], abstract: ['abstract', 'late_abstract', 'extended_abstract', 'poster', 'discussion_paper'], any: [...submissionTypes]}[question.kind];
    const now = Date.now();
    const midnight = question.day ? new Date(`${question.day}T00:00:00`).getTime() : now;
    return deadlineGroups.flatMap((item) => {
      const steps = JSON.parse(item.dataset.deadlines);
      // Our estimate stays open up to two weeks after its day (ADR-078).
      const ahead = (step) => Date.parse(step.at) + (step.estimated ? step.grace || 0 : 0) * 864e5 > now;
      const onDay = (step) => (!question.day ? ahead(step) : step.estimated || step.approximate_time ? step.day >= question.day : Date.parse(step.at) > midnight);
      const fits = steps.some((paper) => types.includes(paper.type) && !paper.gate_for && ahead(paper) && onDay(paper)
        && steps.filter((step) => step.gate_for === paper.type).every((first) => ahead(first)
          && (onDay(first) || (Date.parse(paper.at) - Date.parse(first.at)) / 864e5 < 32)));
      const registered = stateByRow.get(item).kind === 'registered';  // listed, not counted (ADR-080)
      const shown = !item.hidden;
      return shown === (fits || registered) || item.dataset.conferenceStart <= new Date(now).toISOString().slice(0, 10) ? [] : [[item.dataset.edition, shown, fits]];
    });
  });
  for (const [one, other] of [['full', ''], ['abstract', ''], ['any', '2026-12-20'], ['full', '2026-12-31'], ['full', '2027-01-20'], ['abstract', '2027-02-01'], ['full', '2027-03-15'], ['any', '2027-10-15']]) {
    await own.evaluate(([one, other]) => { question.kind = one; question.day = other; applyFilters(); }, [one, other]);
    assert.deepEqual(await wrongRows(), [], `${one} ${other || 'now'}`);
    const answers = await own.$$eval('#deadlines-body > tr:not([hidden]) [data-spare]', (items) => items.map((item) => (item.hidden ? '' : item.textContent)));
    const words = other ? /^(~?\d+ days? to spare|due that day|until \d\d:\d\d that day|may close first|register first)$/ : /^$/;
    assert(answers.length > 5 && answers.every((text) => words.test(text)), `${one} ${other}: ${answers.filter((text) => !words.test(text))}`);
  }
  // Some weeks later several of our estimates have passed, and their extra days run.
  await own.evaluate(() => { window.testClock = '2027-03-20T12:00:00Z'; });
  for (const [one, other] of [['full', ''], ['any', '2027-03-22'], ['full', '2027-03-22']]) {
    await own.evaluate(([one, other]) => { question.kind = one; question.day = other; applyFilters(); }, [one, other]);
    assert.deepEqual(await wrongRows(), [], `${one} ${other || 'now'} in March`);
  }
  assert(await own.evaluate(() => { question.day = ''; applyFilters(); return deadlineGroups.some((item) => !item.hidden && stateByRow.get(item).action.overdue); }));
  // What has passed is not said to be ahead.
  const tenses = await own.evaluate(() => {
    question.day = '2027-03-22';
    openOnly = false;
    applyFilters();
    return deadlineGroups.flatMap((item) => {
      const state = stateByRow.get(item);
      const tip = item.querySelector('[data-spare]').dataset.tip || '';
      return state.kind === 'early' || state.paper ? [[(state.last || state.action).time > Date.now(), tip]] : [];
    });
  });
  assert(tenses.some(([ahead]) => ahead) && tenses.some(([ahead]) => !ahead));
  assert(tenses.every(([ahead, tip]) => (ahead ? / is (due )?(around )?[A-Z]/ : / was expected around /).test(tip)), JSON.stringify(tenses));
  await own.evaluate(() => { window.testClock = ''; openOnly = true; });
  await own.locator('#clear-filters').click();
  assert.deepEqual(await listed(), everything, 'Clear filters clears the question');
  assert.deepEqual(await own.evaluate(() => hiddenWords(['other'])), ['Show 1 other', 'Show it: 1 takes no submissions']);
  assert.equal(await sentence(), 'I have a submission ready now');

  // ---- A kind, then a day, from the menus; each is one step for the Back button.
  assert.deepEqual(await day.locator('option').allTextContents(), ['now', 'on Dec 1', 'on Jan 1, 2027', 'on Feb 1, 2027', 'on Mar 1, 2027', 'on another day…']);
  await kind.selectOption('abstract');
  assert.equal(await sentence(), 'I have an abstract or poster ready now');
  await kind.selectOption('full');
  assert.equal(await query(), '?kind=full');
  const papersNow = await listed();
  assert(papersNow.length < everything.length);
  await day.selectOption('2027-03-01');
  assert.equal(await sentence(), 'I have a full paper ready on Mar 1, 2027');
  assert.equal(await query(), '?ready=2027-03-01&kind=full');
  const papersThen = await listed();
  assert.match(await counter.innerText(), new RegExp(`^${papersThen.length} open then$`));
  await own.goBack();
  assert.equal(await sentence(), 'I have a full paper ready now');
  assert.deepEqual(await listed(), papersNow);
  await own.goForward();
  assert.deepEqual(await listed(), papersThen);

  // ---- A day of one's own, by keyboard: the menu opens a date field, Enter ends it.
  await own.evaluate(() => { HTMLInputElement.prototype.showPicker = () => {}; });  // the browser's calendar would take the keys
  await day.focus();
  await day.selectOption('pick');
  assert(await field.isVisible());
  assert.equal(await own.evaluate(() => document.activeElement.id), 'ask-date');
  assert.equal(await sentence(), 'I have a full paper ready on Mar 1, 2027', 'Nothing changes before a day is chosen');
  await field.fill('2026-11-02');
  assert.deepEqual(await listed(), papersThen, 'A day that is over is not taken');
  await field.evaluate((input) => { input.value = '2027-03-01'; });
  const entries = await own.evaluate(() => history.length);
  await own.keyboard.press('ArrowUp');  // one month, day or year later: computers write dates in another order
  await own.keyboard.press('ArrowUp');
  await own.keyboard.press('ArrowDown');
  assert.equal(await own.evaluate(() => history.length), entries + 1, 'However a day is typed, Back needs one step');
  assert.match(await sentence(), /^I have a full paper ready on (Apr 1, 2027|Mar 2, 2027|Mar 1, 2028)$/);
  assert(await field.isVisible(), 'A date that is typed may still change');
  await own.keyboard.press('Enter');
  assert(await field.isHidden());
  assert.equal(await own.evaluate(() => document.activeElement.id), 'ask-day');
  await day.selectOption('pick');
  await field.fill('2027-03-15');
  assert(await field.isHidden(), 'A day chosen in the calendar ends the choice');
  assert.equal(await own.evaluate(() => document.activeElement.id), 'ask-day');
  assert.equal(await day.evaluate((menu) => menu.selectedOptions[0].textContent), 'on Mar 15, 2027');
  assert.notEqual(await own.locator('.ask-menu').nth(1).evaluate((menu) => getComputedStyle(menu).outlineStyle), 'none', 'The words of the menu show the focus');
  await day.selectOption('pick');
  await own.locator('h1').click();
  assert(await field.isHidden(), 'The field closes when the reader goes on');
  assert.equal(await sentence(), 'I have a full paper ready on Mar 15, 2027');

  // ---- What the rows say, and what the others say once they are shown.
  const answer = (edition) => row(edition).locator('[data-spare]');
  assert.equal(await answer('ieee-ner-2027').innerText(), 'due that day');
  assert.equal(await answer('iccp-2027').innerText(), '1 day to spare');
  assert.equal(await answer('acm-mm-2027').innerText(), 'may close first');
  const hidden = Number((await others.getAttribute('title')).match(/(\d+) take no full papers/)[1]);
  assert.match(await others.innerText(), /^\d+ close before$/);
  assert.match(await others.getAttribute('title'), /^Show them: \d+ close before that day, \d+ take no full papers, \d+ are closed already$/);
  await others.click();
  assert.equal(await answer('icml-2027').innerText(), 'closes before');
  assert.match(await answer('icml-2027').getAttribute('data-tip'), /^The last deadline for full papers is Jan 22, 2027, before Mar 15, 2027\.$/);
  assert.equal(await own.locator('[data-spare]:text-is("no full paper")').count(), hidden);
  assert(await own.$$eval('#deadlines-body > tr.is-away', (rows) => rows.length > 10 && rows.every((item) => item.querySelector('.time-left').dataset.urgency === 'calm')), 'Amber is for steps that answer');
  await others.click();

  // An opened schedule is calm as well, when its venue does not answer.
  await others.click();
  const late = await own.evaluate(() => { window.testClock = '2027-01-20T12:00:00Z'; applyFilters(); return [...document.querySelectorAll('tr.is-away [data-deadline-row][data-urgency]')].map((item) => item.closest('tr').id); });
  assert.deepEqual(late, []);
  assert(await own.evaluate(() => { question.day = ''; applyFilters(); return document.querySelectorAll('[data-deadline-row][data-urgency]').length > 0; }));
  await own.evaluate(() => { window.testClock = ''; question.day = '2027-03-15'; applyFilters(); });
  await others.click();

  // ---- The abstract is due before the paper is ready: the row says to register first.
  await own.evaluate(() => { question.day = '2027-01-20'; applyFilters(); });
  assert.equal(await answer('icml-2027').innerText(), 'register first');
  assert.match(await row('icml-2027').locator('[data-next-what]').innerText(), /^Abstract/);
  assert.equal(await row('icml-2027').locator('[data-papers-note]').innerText(), 'Paper Jan 22, 2027');
  assert.match(await answer('icml-2027').getAttribute('data-tip'), /^The required first step is due Jan 14, 2027, before your paper is ready\. Take it in time: the paper itself is due Jan 22, 2027\.$/);

  // ---- One line under the number: the answer takes the place of the reader's own clock.
  await own.evaluate(() => { window.testClock = '2027-01-10T12:00:00Z'; refreshInPlace(); });
  assert(await row('icml-2027').locator('[data-own-clock]').isHidden());
  await own.evaluate(() => { resetQuestion(); applyFilters(); });
  assert(await row('icml-2027').locator('[data-own-clock]').isVisible());

  // ---- The numbers beside the filters answer the same question (ADR-081).
  const promised = await own.evaluate(() => {
    question.kind = 'full'; question.day = '2027-04-01'; applyFilters();
    history.pushState = history.replaceState = () => {};  // browsers limit address changes
    const out = [...document.querySelectorAll('[data-family-toggle], [data-filter-group="icore"]')].map((input) => {
      const number = Number(input.closest('label').querySelector('.facet-n').firstChild.data);
      input.click();
      const real = Number(document.querySelector('#result-count').textContent.match(/\d+/)[0]);
      input.click();
      return [input.value || input.dataset.familyToggle, number, real];
    });
    delete history.pushState;
    delete history.replaceState;
    return out;
  });
  assert(promised.length > 10 && promised.every(([, number, real]) => number === real), JSON.stringify(promised));

  // ---- A range counts from the chosen day.
  await own.evaluate(() => { window.testClock = ''; question.kind = 'full'; question.day = '2027-03-15'; applyFilters(); });
  await own.locator('[data-within="30"]').click();
  const soon = await listed();
  assert(soon.length > 3 && soon.length < papersThen.length && soon.includes('ieee-ner-2027'));
  assert(await own.$$eval('#deadlines-body > tr:not([hidden])', (rows) => rows.every((item) => {
    const {action, paper} = stateByRow.get(item);
    return (paper || action).time < Date.parse('2027-04-14T00:00:00+02:00');
  })));
  assert.equal(await query(), '?within=30&ready=2027-03-15&kind=full');
  await own.locator('[data-within="0"]').click();

  // ---- Both layouts answer. The other tab lists venues, not dates, so it asks nothing.
  const inTable = await listed();
  await own.locator('[data-view="agenda"]').click();
  assert.deepEqual([...await own.$$eval('#deadlines-body > tr[data-deadline-group]:not([hidden])', (rows) => rows.map((item) => item.dataset.edition))].sort(), [...inTable].sort());
  assert(await answer('iccp-2027').isVisible());
  await own.locator('[data-view="table"]').click();
  await openMap(own);
  assert(await own.locator('#question').isHidden());
  assert.doesNotMatch(await counter.innerText(), /then/);
  assert(await own.locator('[data-conference-row][data-edition="icml-2027"]').isVisible(), 'It closes before the day, and is a conference all the same');
  await own.locator('#tab-deadlines').click();
  assert(await own.locator('#question').isVisible());

  // ---- No venue left: the message repeats the question.
  await own.locator('#search').fill('ijcai');
  assert.equal(await own.locator('#deadlines-empty p').first().innerText(), 'The one matching conference takes no full papers that are ready on Mar 15, 2027.');
  await own.locator('#search').fill('');

  // ---- A link to a venue judges it as of today; one that answers keeps the question.
  await own.evaluate(() => { location.hash = '#iccp-2027'; });
  await own.waitForFunction(() => document.querySelector('[data-edition="iccp-2027"].is-expanded'));
  assert.equal(await sentence(), 'I have a full paper ready on Mar 15, 2027');
  await own.evaluate(() => { location.hash = '#icml-2027'; });
  await own.waitForFunction(() => !question.day);
  assert(await row('icml-2027').isVisible());
  assert.equal(await sentence(), 'I have a submission ready now');

  // ---- A link to a venue that has closed shows the closed ones. The question asked then
  // starts with those that answer, and Back returns to the link.
  const gone = await own.evaluate(() => deadlineGroups.find((item) => stateByRow.get(item).kind === 'closed' && stateByRow.get(item).milestone).dataset.edition);
  await open(`#${gone}`);
  await own.waitForFunction((edition) => document.querySelector(`#deadline-${edition}`)?.dataset.expanded === 'true', gone);
  await kind.selectOption('full');
  await day.selectOption('2027-03-01');
  assert.deepEqual(await listed(), papersThen);
  await own.goBack();
  await own.goBack();
  assert.equal(await own.evaluate(() => location.search + location.hash), `?all=1#${gone}`);

  // ---- Addresses: what the page understands, and nothing else.
  for (const [end, words, left] of [
    ['?ready=2027-03-15&kind=full', 'I have a full paper ready on Mar 15, 2027', '?ready=2027-03-15&kind=full'],
    ['?ready=2027-03-15', 'I have a submission ready on Mar 15, 2027', '?ready=2027-03-15'],
    ['?ready=2027-02-30&kind=full', 'I have a full paper ready now', '?kind=full'],
    ['?ready=2026-11-25', 'I have a submission ready now', ''],
    ['?ready=tomorrow&kind=toString&field=any', 'I have a submission ready now', ''],
    ['?after=pakdd-2027&ready=2027-03-15', 'I have a full paper ready after PAKDD decides, Feb 26, 2027', '?after=pakdd-2027'],
    ['?after=pakdd-2027&kind=any&field=any', 'I have a submission ready after PAKDD decides, Feb 26, 2027', '?after=pakdd-2027&field=any&kind=any'],
  ]) {
    await open(end);
    assert.equal(await sentence(), words, end);
    await own.evaluate(() => applyFilters());
    assert.equal(await query(), left, end);
  }
  // Another day, chosen in the sentence, ends a Plan B and keeps its kind.
  await open('?after=pakdd-2027');
  await day.selectOption('2027-02-01');
  assert.equal(await sentence(), 'I have a full paper ready on Feb 1, 2027');
  assert(await own.locator('#focus-banner').isHidden());

  // ---- The day comes while the page is open: now it is ready.
  await own.evaluate(() => { window.testClock = '2027-01-31T22:59:00Z'; refreshInPlace(); });
  assert.equal(await sentence(), 'I have a full paper ready on Feb 1');
  await own.evaluate(() => { window.testClock = '2027-01-31T23:00:00Z'; refreshInPlace(); });
  assert.equal(await sentence(), 'I have a full paper ready now');
  assert.equal(await query(), '?kind=full');
  await own.evaluate(() => { window.testClock = ''; });

  // ---- Narrow screens and larger letters: the longest sentence breaks, the page does not.
  await open();
  const longest = await own.evaluate(() => [...document.querySelectorAll('[data-plan-b]')].map((button) => planBFocus(button.dataset.planB))
    .filter((plan) => plan?.decision.time > Date.now()).sort((a, b) => b.title.length - a.title.length)[0].edition);
  for (const [width, size] of [[390, ''], [320, ''], [768, ''], [1200, ''], [1280, '150%'], [1280, '200%']]) {
    await own.setViewportSize({width, height: 800});
    await own.evaluate(([edition, size]) => {
      document.documentElement.style.fontSize = size;
      focus = planBFocus(edition);
      question.kind = 'abstract';
      applyFilters();
    }, [longest, size]);
    assert(!(await own.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `No overflow at ${width}px ${size}`);
    assert(await own.locator('#question select').evaluateAll((menus) => menus.every((menu) => {
      const box = menu.getBoundingClientRect();
      const words = menu.previousElementSibling.getBoundingClientRect();
      return box.height >= (innerWidth <= 760 ? 36 : 24) && box.left <= words.left && box.right >= words.right && box.top <= words.top && box.bottom >= words.bottom;
    })), `Each menu lies over its own words at ${width}px ${size}`);
  }
  // The date field opens on the screen, wherever the sentence ends.
  await own.evaluate(() => { document.documentElement.style.fontSize = ''; focus = null; });
  for (const width of [390, 320, 1440]) for (const one of ['any', 'full', 'abstract']) {
    await own.setViewportSize({width, height: 800});
    const out = await own.evaluate((name) => {
      question.kind = name;
      applyFilters();
      openDayField(true);
      const box = dayField.getBoundingClientRect();
      const wide = document.documentElement.scrollWidth > innerWidth;
      openDayField(false);
      return box.left < 0 || box.right > innerWidth || wide || box.width < 100;
    }, one);
    assert.equal(out, false, `Date field at ${width}px, ${one}`);
  }
  // On a tablet the answers keep to one line.
  await own.setViewportSize({width: 1024, height: 768});
  await open('?ready=2027-01-20&kind=full');
  const broken = await own.$$eval('#deadlines-body > tr:not([hidden]) [data-spare]:not([hidden])', (items) => [items.length, items.filter((item) => item.offsetHeight > 20).map((item) => item.textContent)]);
  assert(broken[0] > 20);
  assert.deepEqual(broken[1], []);
  // With larger letters the two tabs of a phone break inside the screen.
  await own.setViewportSize({width: 390, height: 844});
  await open();
  await own.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  assert.deepEqual(await own.$$eval('.tab-button, .calendar-button', (parts) => parts.filter((part) => part.getBoundingClientRect().right > innerWidth).map((part) => part.textContent.trim())), []);
  await own.evaluate(() => { document.documentElement.style.fontSize = ''; });
  // High contrast: the switch shows whether it is on, the menus show their arrows.
  await own.setViewportSize({width: 1440, height: 800});
  await own.emulateMedia({forcedColors: 'active'});
  const shade = (on) => own.evaluate((checked) => { starred.add('icml'); renderStars(); starredOnly.checked = checked; applyFilters(); return getComputedStyle(document.querySelector('.starred-toggle')).backgroundColor; }, on);
  assert.notEqual(await shade(true), await shade(false));
  assert.notEqual(...await own.evaluate(() => [getComputedStyle(document.querySelector('.ask-menu'), '::after').backgroundColor, getComputedStyle(document.body).backgroundColor]));
  await own.emulateMedia({forcedColors: 'none'});
  await own.evaluate(() => { starred.clear(); renderStars(); });

  // ---- The head: one line, with as much of its second part as fits beside the name. With
  // large letters nothing overlaps, and the title of the filters keeps its button.
  await open();
  for (const [width, size, parts, lines] of [[1440, '', 2, 1], [1200, '', 1, 1], [1024, '', 0, 1], [800, '', 0, 1], [761, '', 0, 1], [1440, '150%', 0, 1], [1200, '150%', 0, 2], [1024, '150%', 0, 2], [800, '150%', 0, 2]]) {
    await own.setViewportSize({width, height: 800});
    await own.evaluate((letters) => { document.documentElement.style.fontSize = letters; }, size);
    const head = await own.evaluate(() => {
      const words = (part) => { const range = document.createRange(); range.selectNodeContents(part); return range.getBoundingClientRect(); };
      const shown = [...document.querySelectorAll('.brand-line, .subhead b, .subhead span, .table-tabs, .header-actions, .controls > h2, .rail-toggle')]
        .map((part) => [part.className || part.tagName, part.matches('h2') ? words(part) : part.getBoundingClientRect(), part.closest('.subhead')?.offsetWidth ?? 99]).filter(([, box, outer]) => box.width > 2 && outer > 2);
      const meet = ([, a], [, b]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      const tops = ['.brand-line', '.header-actions'].map((part) => { const box = document.querySelector(part).getBoundingClientRect(); return box.top + box.height / 2; });
      return {overlaps: shown.flatMap((one, index) => shown.slice(index + 1).filter((other) => meet(one, other)).map((other) => `${one[0]} and ${other[0]}`)),
        parts: shown.filter(([name]) => name === 'B' || name === 'SPAN').length, lines: Math.abs(tops[0] - tops[1]) < 8 ? 1 : 2};
    });
    assert.deepEqual(head, {overlaps: [], parts, lines}, `Head at ${width}px ${size}`);
  }

  // ---- The question needs the script, so a page without it does not ask.
  const bare = await page.context().browser().newPage({javaScriptEnabled: false});
  await bare.goto(base);
  assert(await bare.locator('#question').isHidden());
  await bare.close();
  assert.deepEqual(errors, []);
  await context.close();
  console.log(`Question passed: kinds, days and ranges against the stored dates, answers, menus, keyboard, Back, addresses, agenda, links, midnight, narrow screens, head.`);
}
