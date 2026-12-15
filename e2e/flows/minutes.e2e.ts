// Flow: Minutes (/minutes, crf04/statsplus#534). A signed-in reader opens
// tonight's projected minutes, sits a questionable player and watches his
// teammates take the minutes, then steps back to a finished date with actual
// minutes and the running track record.
import { expect } from 'e2e';
import { overflowsHorizontally, signedInTest, signedOutTest } from './support/courtai.ts';

signedInTest(
  'tonight opens with its flags, a sitting player moves his team, and a finished date shows actuals',
  { tags: ['critical'] },
  async ({ app, screen, browser, api }) => {
    await app.open('/');
    await screen.getByRole('navigation', 'Primary').getByRole('link', 'Minutes').tap();

    await expect(browser).toHaveURL('/minutes');
    await expect(screen.getByRole('heading', 'Monday, December 14, 2026')).toBeVisible();
    expect(api.sent('/api/minutes/slates/2026-12-14', 'GET')).toHaveLength(1);
    await expect(screen.getByText('Before tip')).toBeVisible();

    // The record is the index's: only 2026-12-10 is scored.
    const record = screen.getByRole('region', 'Track record');
    await expect(record.getByText('4.02')).toBeVisible();
    await expect(record.getByText('4.27')).toBeVisible();

    await expect(screen.getByRole('listitem', 'Allen Graves flag')).toBeVisible();
    await expect(screen.getByRole('listitem', 'Jock Landale flag').getByText('+5.9')).toBeVisible();
    expect(await overflowsHorizontally(browser)).toBe(false);

    const chi = screen.getByRole('region', 'CHI minutes');
    const hawkinsRead = chi
      .getByRole('row')
      .filter({ hasText: 'Jordan Hawkins' })
      .getByRole('cell');
    await expect(hawkinsRead.first()).toHaveText('6');
    await expect(chi.getByRole('button', 'Norman Powell S')).toBeVisible();

    await chi.getByRole('group', 'Norman Powell').getByRole('button', 'Sits').tap();
    await expect(hawkinsRead.first()).toHaveText('20');
    await expect(chi.getByRole('button', 'Norman Powell S')).toHaveCount(0);
    await expect(
      chi.getByRole('group', 'Norman Powell').getByRole('button', 'Sits'),
    ).toHaveAttribute('aria-pressed', 'true');

    // The reason opens under the row and closes again.
    await expect(chi.getByText('season 14.2')).toHaveCount(0);
    await chi.getByRole('button', 'Jordan Hawkins Role').tap();
    await expect(chi.getByRole('button', 'Jordan Hawkins Role')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(chi.getByText('season 14.2')).toBeVisible();
    await chi.getByRole('button', 'Jordan Hawkins Role').tap();
    await expect(chi.getByText('season 14.2')).toHaveCount(0);

    await screen.getByRole('button', 'Previous date').tap();
    await expect(browser).toHaveURL('/minutes?date=2026-12-10');
    await expect(screen.getByRole('heading', 'Thursday, December 10, 2026')).toBeVisible();
    await expect(screen.getByText('Final · actual minutes in')).toBeVisible();
    await expect(screen.getByRole('button', 'Previous date')).toBeDisabled();
    await expect(
      screen.getByRole('region', 'Track record').getByText(/flags right 25 of 34/),
    ).toBeVisible();

    // A long flag list shows the biggest eight until asked for the rest.
    await expect(screen.getByRole('listitem', 'Nikola Vučević flag')).toBeVisible();
    await expect(screen.getByRole('listitem', 'Meleek Thomas flag')).toHaveCount(0);
    await screen.getByRole('button', 'Show all 14 flags').tap();
    await expect(screen.getByRole('listitem', 'Meleek Thomas flag')).toBeVisible();

    // A finished date opens each team on the case that happened: OG Anunoby sat.
    const nyk = screen.getByRole('region', 'NYK minutes');
    await expect(nyk.getByText('What happened')).toBeVisible();
    await expect(nyk.getByRole('group', 'OG Anunoby').getByRole('button', 'Sits')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(nyk.getByRole('columnheader', 'Actual')).toBeVisible();
    const brunson = nyk.getByRole('row').filter({ hasText: 'Jalen Brunson' }).getByRole('cell');
    await expect(brunson.first()).toHaveText('36');
    await expect(brunson.last()).toHaveText('36.6');

    // A case that did not happen has no actual minutes to show.
    await nyk.getByRole('group', 'OG Anunoby').getByRole('button', 'Plays').tap();
    await expect(nyk.getByRole('columnheader', 'Actual')).toHaveCount(0);
    await expect(nyk.getByText('What happened')).toHaveCount(0);
    expect(await overflowsHorizontally(browser)).toBe(false);
  },
);

signedInTest(
  'a date with no read says so and links to the newest',
  async ({ app, screen, browser }) => {
    await app.open('/minutes?date=2026-12-11');

    await expect(screen.getByText('No minutes read for this date.')).toBeVisible();
    await expect(screen.getByRole('button', 'Previous date')).toBeEnabled();
    await screen.getByRole('link', 'Open the newest read →').tap();
    await expect(browser).toHaveURL('/minutes?date=2026-12-14');
    await expect(screen.getByRole('heading', 'Monday, December 14, 2026')).toBeVisible();
  },
);

signedOutTest(
  'signed out, the page asks for an account and reads nothing',
  async ({ app, screen, api }) => {
    await app.open('/minutes');

    await expect(screen.getByRole('heading', 'Sign in to view minutes')).toBeVisible();
    await expect(screen.getByRole('link', 'Minutes')).toHaveCount(0);
    expect(api.requests.filter((request) => request.path.startsWith('/api/minutes'))).toEqual([]);
  },
);
