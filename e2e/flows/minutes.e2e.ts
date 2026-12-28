// Flow: Minutes (/minutes, crf04/statsplus#534, #538, #545). A signed-in reader opens
// tonight's lineup cards, jumps from the biggest change to his row, sits a
// questionable player and watches his teammates take the minutes, opens why a
// ruled-out player is out, then steps back to a finished date with actual
// minutes.
import { expect } from 'e2e';
import { overflowsHorizontally, signedInTest, signedOutTest } from './support/courtai.ts';

signedInTest(
  'tonight opens on lineup cards, a change opens its player, a sitting player moves his team, and a finished date shows actuals',
  { tags: ['critical'] },
  async ({ app, screen, browser, api }) => {
    await app.open('/');
    await screen.getByRole('navigation', 'Primary').getByRole('link', 'Minutes').tap();

    await expect(browser).toHaveURL('/minutes');
    await expect(screen.getByRole('heading', 'Monday, December 14, 2026')).toBeVisible();
    expect(api.sent('/api/minutes/slates/2026-12-14', 'GET')).toHaveLength(1);
    await expect(screen.getByText('Before tip')).toBeVisible();

    // The typical miss is the index record's: only 2026-12-10 is scored.
    await expect(screen.getByText('Typical miss ±4.0 min')).toBeVisible();
    await expect(screen.getByRole('button', 'All 3')).toHaveAttribute('aria-pressed', 'true');
    expect(await overflowsHorizontally(browser)).toBe(false);

    // The largest change comes first and opens its bench player's row.
    const changes = screen.getByRole('region', 'Biggest changes 4');
    await expect(changes.getByRole('button').first()).toHaveAccessibleName(
      'Allen Graves: 15 tonight vs 23 usual',
    );
    const torCha = screen.getByRole('article', 'TOR @ CHA');
    await expect(torCha.getByRole('button', 'Allen Graves')).toHaveCount(0);
    await changes.getByRole('button', 'Allen Graves: 15 tonight vs 23 usual').tap();
    await expect(torCha.getByRole('button', 'Hide bench')).toHaveAttribute('aria-expanded', 'true');
    await expect(torCha.getByRole('button', 'Allen Graves')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(torCha.getByText('Likely range 8–23')).toBeVisible();

    // The bench opens and closes for both teams.
    const miaChi = screen.getByRole('article', 'MIA @ CHI');
    const chi = miaChi.getByRole('region', 'CHI minutes');
    await expect(chi.getByRole('button', 'Jordan Hawkins')).toHaveCount(0);
    await miaChi.getByRole('button', 'Show bench 6 · 6').tap();
    await expect(miaChi.getByRole('button', 'Hide bench')).toHaveAttribute('aria-expanded', 'true');
    const hawkins = chi.getByRole('listitem').filter({ hasText: 'Jordan Hawkins' });
    await expect(hawkins.getByText('6', { exact: true })).toBeVisible();
    await expect(hawkins.getByText('↓16')).toBeVisible();

    // Sitting Powell strikes him out and moves his minutes to Hawkins.
    const powell = chi.getByRole('button', 'Norman Powell sits');
    await expect(powell).toHaveAttribute('aria-pressed', 'false');
    await powell.tap();
    await expect(powell).toHaveAttribute('aria-pressed', 'true');
    await expect(powell).toHaveText('Sits');
    await expect(hawkins.getByText('20', { exact: true })).toBeVisible();
    await expect(hawkins.getByText('↑14')).toBeVisible();
    await expect(hawkins.getByText('↓16')).toHaveCount(0);

    // The reason opens under the row and closes again.
    await expect(chi.getByText('season 14.2')).toHaveCount(0);
    await chi.getByRole('button', 'Jordan Hawkins').tap();
    await expect(chi.getByRole('button', 'Jordan Hawkins')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await expect(chi.getByText('season 14.2')).toBeVisible();
    await chi.getByRole('button', 'Jordan Hawkins').tap();
    await expect(chi.getByText('season 14.2')).toHaveCount(0);

    // Players ruled out list under each team; a tap shows why and his usual minutes.
    const dosunmu = chi.getByRole('button', 'Ayo Dosunmu, new tonight');
    await expect(dosunmu).toBeVisible();
    await expect(chi.getByRole('button', 'Lonzo Ball, out all season')).toBeVisible();
    const mia = miaChi.getByRole('region', 'MIA minutes');
    const herro = mia.getByRole('button', 'Tyler Herro, out 3 games');
    await expect(herro).toHaveAttribute('aria-expanded', 'false');
    await herro.tap();
    await expect(mia.getByText('Left Ankle Sprain · usually 32 min')).toBeVisible();
    await herro.tap();
    await expect(mia.getByText('Left Ankle Sprain · usually 32 min')).toHaveCount(0);

    await miaChi.getByRole('button', 'Hide bench').tap();
    await expect(chi.getByRole('button', 'Jordan Hawkins')).toHaveCount(0);
    expect(await overflowsHorizontally(browser)).toBe(false);

    await screen.getByRole('button', 'Previous date').tap();
    await expect(browser).toHaveURL('/minutes?date=2026-12-10');
    await expect(screen.getByRole('heading', 'Thursday, December 10, 2026')).toBeVisible();
    await expect(screen.getByText('Final · actual minutes in')).toBeVisible();
    await expect(screen.getByRole('button', 'Previous date')).toBeDisabled();

    // A finished date opens each team on the case that happened: OG Anunoby sat.
    const nykCha = screen.getByRole('article', 'NYK @ CHA');
    await expect(nykCha.getByText('Final', { exact: true })).toBeVisible();
    const nyk = nykCha.getByRole('region', 'NYK minutes');
    const anunoby = nyk.getByRole('button', 'OG Anunoby sits');
    await expect(anunoby).toHaveAttribute('aria-pressed', 'true');
    const brunson = nyk.getByRole('listitem').filter({ hasText: 'Jalen Brunson' });
    await expect(brunson.getByText('played 36.6')).toBeVisible();
    await expect(brunson.getByText('36', { exact: true })).toBeVisible();

    // A case that did not happen has no actual minutes to show.
    await anunoby.tap();
    await expect(brunson.getByText('played 36.6')).toHaveCount(0);
    await expect(brunson.getByText('35', { exact: true })).toBeVisible();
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
  'signed out, a link opens its game and last night, and a Q or the prompt signs up for the full page',
  { tags: ['critical'] },
  async ({ app, screen, browser, api }) => {
    await app.open('/');
    await screen.getByRole('navigation', 'Primary').getByRole('link', 'Minutes').tap();
    await expect(browser).toHaveURL('/minutes');
    // Without a game the night's biggest change opens: Allen Graves, TOR.
    await expect(screen.getByRole('article', 'TOR @ CHA')).toBeVisible();
    await expect(browser).toHaveTitle('NBA Minutes Projections Today | CourtAI');

    await app.open('/minutes?game=MIA-CHI');
    await expect(screen.getByRole('heading', 'Monday, December 14, 2026')).toBeVisible();
    const tonight = screen.getByRole('article', 'MIA @ CHI');
    await expect(tonight).toBeVisible();
    await expect(screen.getByRole('article', 'TOR @ CHA')).toHaveCount(0);
    expect(api.sent('/api/minutes/preview', 'GET').at(-1)?.search.get('game')).toBe('MIA-CHI');
    expect(
      api.requests.filter((request) => request.path.startsWith('/api/minutes/slates')),
    ).toEqual([]);

    const prompt = screen.getByRole('region', 'See all 3 games tonight');
    await expect(prompt.getByRole('button', 'Sign up free')).toBeVisible();

    // Last night's board, with actual minutes for the case that happened.
    await expect(screen.getByRole('heading', 'Thursday, December 10, 2026')).toBeVisible();
    const nyk = screen.getByRole('article', 'NYK @ CHA').getByRole('region', 'NYK minutes');
    await expect(nyk.getByRole('button', 'OG Anunoby sits')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const brunson = nyk.getByRole('listitem').filter({ hasText: 'Jalen Brunson' });
    await expect(brunson.getByText('played 36.6')).toBeVisible();
    expect(await overflowsHorizontally(browser)).toBe(false);

    // Tonight's card gets the board's styles, as last night's cards do.
    const paddings = await browser.evaluate(() =>
      [...document.querySelectorAll('.minutes-card')].map((card) =>
        ['.minutes-name', '.minutes-bench-toggle'].map((control) => {
          const node = card.querySelector(control);
          return node && getComputedStyle(node).padding;
        }),
      ),
    );
    expect(paddings[0]).toEqual(['6px 0px', '12px 18px']);
    expect(paddings[1]).toEqual(paddings[0]);

    // Tonight's Q is a sign-up, and the full page replaces the preview.
    await tonight
      .getByRole('region', 'CHI minutes')
      .getByRole('button', 'Norman Powell sits, needs an account')
      .tap();
    await expect(screen.getByRole('button', 'All 3')).toBeVisible();
    await expect(screen.getByRole('region', 'See all 3 games tonight')).toHaveCount(0);
    await expect(screen.getByRole('article', 'TOR @ CHA')).toBeVisible();
  },
);

signedOutTest('signed out with nothing stored, the page says so', async ({ app, screen, api }) => {
  await api.override({ '/api/minutes/preview': { body: { tonight: null, last_finished: null } } });
  await app.open('/minutes');
  await expect(screen.getByText('No minutes reads yet.')).toBeVisible();
});
