import assert from 'node:assert/strict';
import {onlyOpen, showClosed, tokenColor} from './ui.mjs';



export async function checkSubmissionBehavior(page) {
  const opportunitiesOnly = await onlyOpen(page);
  await showClosed(page, true);
  const aamas = page.locator('[data-deadline-group][data-edition="aamas-2027"]');
  const mlsys = page.locator('[data-deadline-group][data-edition="mlsys-2027"]');
  const status = row => row.locator('[data-submission-status]');
  const note = row => row.locator('[data-papers-note]:visible');  // which papers the step is for (ADR-080)
  const timeLeft = row => row.locator('[data-time-left]');
  const summary = row => row.locator('[data-deadline-row][data-summary]');
  const setClock = async at => page.evaluate(at => {
    Date.now = () => Date.parse(at);
    applyFilters();
  }, at);
  const checkCountdown = async (row, at, left) => {
    assert.equal(await summary(row).locator('time').getAttribute('datetime'), at);
    assert.equal(await timeLeft(row).innerText(), left);
  };

  await setClock('2026-10-07T12:00:00Z');
  assert.equal(await status(aamas).getAttribute('data-kind'), 'opportunity');
  // ADR-073: no tag for a confirmed date; the opened row states both facts.
  assert(await status(aamas).isHidden());
  const facts = row => row.locator('[data-submission-facts]').textContent();
  assert.equal(await facts(aamas), 'Deadline: confirmedSubmission site: opening not verified');
  assert.equal(await summary(aamas).getAttribute('data-deadline-type'), 'late_abstract');
  assert.match(await summary(aamas).innerText(), /Blue Sky Ideas abstract registration/);
  await checkCountdown(aamas, '2026-11-06T11:59:00Z', '29 days');
  assert.deepEqual(await note(aamas).allInnerTexts(), ['Main papers closed']);
  assert.equal(await note(aamas).getAttribute('data-tip'),
    'Main papers closed Oct 1. Papers registered in time are due Oct 8. The rank and the acceptance rate describe main papers.');
  await aamas.locator('.deadline-toggle').click();
  assert(await aamas.locator('[data-deadline-type="full_paper"]').isVisible(), 'Closed main-track details must remain available');
  assert.equal(await aamas.locator('[data-deadline-type="abstract"] [data-deadline-passed]').innerText(), 'Passed');
  await aamas.locator('.deadline-toggle').click();

  assert.equal(await status(mlsys).getAttribute('data-kind'), 'scheduled');
  assert.match(await status(mlsys).getAttribute('data-tip'), /opens Oct 19, 2026, 20:00 UTC \(your time: /);
  assert.equal(await summary(mlsys).getAttribute('data-deadline-type'), 'full_paper');
  await checkCountdown(mlsys, '2026-10-30T19:00:00Z', '23 days');
  await mlsys.locator('.deadline-toggle').click();
  assert(await mlsys.locator('[data-deadline-type="full_paper_opens"]').isVisible());
  await mlsys.locator('.deadline-toggle').click();
  // The organizers' day, whatever the reader's clock (ADR-080).
  assert.equal(await status(mlsys).innerText(), 'Opens Oct 19');
  assert.match(await facts(mlsys), /Submission site: opens Oct 19$/);
  assert.equal(await status(mlsys).evaluate(label => getComputedStyle(label).color), await tokenColor(page, '--open'));
  const estimated = page.locator('[data-deadline-group][data-edition="uai-2027"]');
  assert.equal(await status(estimated).getAttribute('data-kind'), 'estimated');
  // ADR-080: no tag, because the date itself says that it is our estimate.
  assert(await status(estimated).isHidden());
  assert.match(await estimated.locator('[data-next-when]').innerText(), /^Around Feb 25, 2027\s+Feb 4 – Mar 11$/);
  assert.equal(await timeLeft(estimated).getAttribute('data-mark'), 'estimate');
  assert.match(await facts(estimated), /^Deadline: estimated/);
  assert.match(await timeLeft(estimated).innerText(), /^~/);

  await setClock('2026-10-19T19:59:59Z');
  assert.equal(await status(mlsys).getAttribute('data-kind'), 'scheduled');
  await setClock('2026-10-19T20:00:00Z');
  assert.equal(await status(mlsys).getAttribute('data-kind'), 'open');
  assert.equal(await status(mlsys).innerText(), 'Open now');
  assert.match(await facts(mlsys), /Submission site: open$/);
  await checkCountdown(mlsys, '2026-10-30T19:00:00Z', '10 days');

  // The Blue Sky abstract has closed. Its registered papers are due a week later, so the
  // venue stays listed under their date, but it is not counted as open (ADR-080).
  await setClock('2026-11-06T12:00:00Z');
  assert.equal(await status(aamas).getAttribute('data-kind'), 'registered');
  assert(await status(aamas).isHidden());
  assert.equal(await summary(aamas).getAttribute('data-deadline-type'), 'short_paper');
  await checkCountdown(aamas, '2026-11-13T11:59:00Z', '6 d 23 h');
  assert.deepEqual(await note(aamas).allInnerTexts(), ['Registered papers only']);
  assert.equal(await note(aamas).getAttribute('data-tip'),
    'The required first step closed on Nov 5. Only papers registered by then can still be submitted.');
  assert.equal(await facts(aamas), 'Deadline: confirmedOpen to: papers registered in time');
  await showClosed(page, false);
  assert(await aamas.isVisible());
  assert.equal(await page.locator('#result-count').textContent(),
    `${await page.locator('[data-deadline-group]:visible').count() - 1} open, and 1 for registered papers only`);
  await setClock('2026-11-13T12:00:00Z');
  assert(!(await aamas.isVisible()), 'The last paper date closes the venue');
  await showClosed(page, true);
  assert.equal(await status(aamas).getAttribute('data-kind'), 'closed');
  assert.equal(await timeLeft(aamas).innerText(), 'Closed');
  assert(await status(aamas).isHidden() && await note(aamas).count() === 0, 'Time left already says Closed');
  await setClock('2026-11-07T12:00:00Z');
  for (const id of ['naacl-2027', 'coling-2027']) {
    const row = page.locator(`[data-deadline-group][data-edition="${id}"]`);
    assert.equal(await status(row).getAttribute('data-kind'), 'opportunity');
    assert.equal(await summary(row).getAttribute('data-deadline-type'), 'regular_paper');
    assert.match(await summary(row).innerText(), /Industry-track/);
  }
  for (const id of ['sigir-2027', 'ieee-ner-2027']) {
    const row = page.locator(`[data-deadline-group][data-edition="${id}"]`);
    assert.equal(await status(row).getAttribute('data-kind'), 'opportunity');
  }
  assert.equal(await status(estimated).getAttribute('data-kind'), 'estimated');
  await setClock('2026-11-14T12:00:00Z');
  const naacl = page.locator('[data-deadline-group][data-edition="naacl-2027"]');
  const coling = page.locator('[data-deadline-group][data-edition="coling-2027"]');
  assert.equal(await status(naacl).getAttribute('data-kind'), 'closed');
  assert.equal(await timeLeft(naacl).innerText(), 'Closed');
  assert.equal(await status(coling).getAttribute('data-kind'), 'opportunity');
  await setClock('2026-10-07T12:00:00Z');

  const cases = await page.evaluate(() => {
    const now = Date.now();
    const makeDeadline = (type, at, extra = {}) => ({
      type, time: Date.parse(at), estimated: false, approximate_time: false, ...extra,
    });
    const paper = extra => makeDeadline('full_paper', '2026-11-01T12:00:00Z', extra);
    const gate = extra => makeDeadline('abstract', '2026-10-20T12:00:00Z', {gate_for: 'full_paper', ...extra});
    const futureOpening = '2026-10-10T12:00:00Z';
    const pastOpening = '2026-10-01T12:00:00Z';
    const fixtures = [
      ['unknown opening', [paper()], 'opportunity', 'full_paper'],
      ['scheduled opening', [paper({opens_at: futureOpening})], 'scheduled', 'full_paper'],
      ['published open', [paper({opens_at: pastOpening})], 'open', 'full_paper'],
      ['observed open', [paper({open_observed_on: '2026-10-05'})], 'open', 'full_paper'],
      ['estimated open date', [paper({estimated: true, opens_at: pastOpening})], 'estimated', 'full_paper'],
      ['estimated paper after confirmed gate', [gate(), paper({estimated: true})], 'estimated', 'abstract'],
      ['estimated mandatory gate', [gate({estimated: true}), paper()], 'estimated', 'abstract'],
      ['mandatory abstract', [gate(), paper()], 'opportunity', 'abstract'],
      ['gate opening unknown despite paper opening', [gate(), paper({opens_at: pastOpening})], 'opportunity', 'abstract'],
      ['mandatory gate scheduled', [gate({opens_at: futureOpening}), paper()], 'scheduled', 'abstract'],
      ['passed mandatory abstract', [gate({time: now - 1}), paper()], 'registered', 'full_paper'],
      ['exactly expired abstract', [gate({time: now}), paper()], 'registered', 'full_paper'],
      ['paper 31 days after its abstract', [gate({time: Date.parse('2026-10-01T12:00:00Z')}), paper()], 'registered', 'full_paper'],
      ['the same with an earlier hour', [gate({time: Date.parse('2026-09-30T13:00:00Z')}), paper()], 'registered', 'full_paper'],
      ['longer gap, so invited authors only', [gate({time: Date.parse('2026-09-30T12:00:00Z')}), paper()], 'closed', null],
      ['passed estimate of a mandatory abstract', [gate({time: now - 1, estimated: true}), paper()], 'closed', null],
      ['the same in its extra days', [gate({time: now - 1, estimated: true, grace: 14}), paper()], 'estimated', 'abstract'],
      ['expired paper', [paper({time: now})], 'closed', null],
      ['expired paper after its abstract', [gate({time: now - 2}), paper({time: now - 1})], 'closed', null],
      ['independent paper track', [gate({time: now - 1}), paper(), makeDeadline('short_paper', '2026-11-12T12:00:00Z')], 'opportunity', 'short_paper'],
      ['organizer and production milestones first', [makeDeadline('workshop_proposal', '2026-10-08T12:00:00Z'), makeDeadline('camera_ready', '2026-10-09T12:00:00Z'), paper()], 'opportunity', 'full_paper'],
      ['only post-submission activity', [paper({time: now - 1}), makeDeadline('paper_update', '2026-10-09T12:00:00Z'), makeDeadline('camera_ready', '2026-10-10T12:00:00Z')], 'closed', null],
      ['organizer proposal without paper information', [makeDeadline('workshop_proposal', '2026-10-08T12:00:00Z')], 'unknown', null],
      ['ARR commitment alone', [makeDeadline('commitment', '2026-10-08T12:00:00Z')], 'unknown', null],
      ['deadline unannounced', [], 'unknown', null],
      ...['workshop_paper', 'poster', 'extended_abstract', 'discussion_paper', 'journal_paper', 'resource_paper', 'special_session_paper'].map(type =>
        [type, [makeDeadline(type, '2026-11-01T12:00:00Z')], 'opportunity', type]),
    ];
    return fixtures.map(([name, details, expectedKind, expectedAction]) => {
      const row = document.createElement('tr');
      Object.assign(row.dataset, {conferenceStart: '2027-06-01', conferenceEnd: '2027-06-03', confidence: 'confirmed'});
      deadlineData.set(row, details);
      const state = submissionState(row, now);
      deadlineData.delete(row);
      return {name, expectedKind, expectedAction, kind: state.kind, action: state.action?.type || null,
        sameMilestone: !state.action || state.action === state.milestone};
    });
  });
  for (const result of cases) {
    assert.equal(result.kind, result.expectedKind, result.name);
    assert.equal(result.action, result.expectedAction, result.name);
    assert(result.sameMilestone, `${result.name}: summary and countdown must use the same action`);
  }

  // Closed rows keep chronological placement without showing a production countdown.
  await page.evaluate(() => {
    window.submissionFixtureBackups = ['aamas-2027', 'mlsys-2027', 'ida-2027'].map(id => {
      const row = document.querySelector(`[data-deadline-group][data-edition="${id}"]`);
      const original = deadlineData.get(row);
      const time = at => Date.parse(`2026-11-${at}T12:00:00Z`);
      const details = id === 'aamas-2027'
        ? [{type: 'full_paper', time: time('01')}]
        : id === 'mlsys-2027'
          ? [{type: 'full_paper', time: Date.now() - 1}, {type: 'camera_ready', time: time('05')}]
          : [{type: 'full_paper', time: time('10')}];
      deadlineData.set(row, details);
      return [row, original];
    });
    applyFilters();
  });
  assert.equal(await timeLeft(mlsys).innerText(), 'Closed');
  assert.deepEqual(await page.locator('[data-deadline-group]:visible').evaluateAll(rows =>
    rows.map(row => row.dataset.edition).filter(id => ['aamas-2027', 'mlsys-2027', 'ida-2027'].includes(id))),
  ['aamas-2027', 'mlsys-2027', 'ida-2027']);
  await page.evaluate(() => {
    for (const [row, original] of window.submissionFixtureBackups) deadlineData.set(row, original);
    delete window.submissionFixtureBackups;
    Date.now = () => Date.parse('2026-10-06T12:00:00Z');
    applyFilters();
  });
  const renderErrors = await page.locator('[data-deadline-group]').evaluateAll(rows =>
    rows.filter(row => !row.hidden).flatMap(row => {
      const state = stateByRow.get(row);
      const summary = row.querySelector('[data-deadline-row][data-summary]');  // ADR-068
      const expectedTime = state.kind === 'closed' ? 'Closed' : state.action
        ? countdownText(state.action, Date.now()) : '\u2013';
      return summary?.dataset.deadlineType === state.milestone.type &&
        Date.parse(summary.querySelector('time').dateTime) === state.milestone.time &&
        row.querySelector('[data-time-left]').textContent === expectedTime
        ? [] : [row.dataset.edition];
    }));
  assert.deepEqual(renderErrors, [], 'Every visible edition must match its selected countdown and collapsed action');

  // A row shows one state, the first that applies (ADR-080): registered papers only, any
  // day, main papers closed, open now or opens on a date. On the first day AAMAS and others
  // have only an open smaller track left; on the second ICDL has one we expect any day.
  const crowded = [];
  for (const at of ['2026-11-01T12:00:00Z', '2027-06-20T12:00:00Z']) {
    await setClock(at);
    crowded.push(...await page.locator('[data-deadline-group]').evaluateAll(rows => rows.filter(row => !row.hidden).map(row => [
      row.dataset.edition,
      ...(row.querySelector('[data-time-left]').textContent === 'any day' ? ['any day'] : []),
      ...[...row.querySelectorAll('[data-papers-note], [data-submission-status]')].filter(tag => !tag.hidden).map(tag => tag.textContent),
    ]).filter(states => states.length > 2).map(states => states.join(' + '))));
  }
  assert.deepEqual(crowded, [], 'A row shows one state');
  await setClock('2026-10-06T12:00:00Z');
  if (opportunitiesOnly) await showClosed(page, false);
  console.log(`Submission behavior passed: AAMAS/MLSys transitions and ${cases.length} route fixtures.`);
}
