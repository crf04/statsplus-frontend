import finishedSlate from '../../e2e/fixtures/minutes-2026-12-10.json';
import tonightSlate from '../../e2e/fixtures/minutes-2026-12-14.json';
import { previewPayload } from './minutesPreviewFixture';
import {
  decodeMinutesIndex,
  decodeMinutesPreview,
  decodeMinutesSlate,
  fetchMinutesPreview,
  fetchMinutesSlate,
  initialToggles,
  selectScenario,
  teamRows,
} from './minutesApi';
import { apiClient } from '../config';

jest.mock('../config', () => ({
  apiClient: { get: jest.fn() },
  getApiUrl: jest.fn(
    (name) =>
      ({ MINUTES_SLATES: '/api/minutes/slates', MINUTES_PREVIEW: '/api/minutes/preview' })[name],
  ),
}));

afterEach(() => jest.clearAllMocks());

const clone = (value) => JSON.parse(JSON.stringify(value));

const indexPayload = {
  dates: [
    { date: '2026-12-14', games: 11, flags: 33, score: null },
    {
      date: '2026-12-13',
      games: 6,
      flags: 13,
      score: { players: 114, read: 4.19, l5: 4.72, flags: 2, flag_hits: 2 },
    },
  ],
  record: { players: 2996, read: 4.24, l5: 4.57, flags: 249, flag_hits: 176 },
};

test('decodes the index into camelCase dates and the track record', () => {
  expect(decodeMinutesIndex(indexPayload)).toEqual({
    dates: [
      { date: '2026-12-14', games: 11, flags: 33, score: null },
      {
        date: '2026-12-13',
        games: 6,
        flags: 13,
        score: { players: 114, read: 4.19, l5: 4.72, flags: 2, flagHits: 2 },
      },
    ],
    record: { players: 2996, read: 4.24, l5: 4.57, flags: 249, flagHits: 176 },
  });
});

test('decodes the empty index', () => {
  expect(
    decodeMinutesIndex({
      dates: [],
      record: { players: 0, read: null, l5: null, flags: 0, flag_hits: 0 },
    }),
  ).toEqual({ dates: [], record: { players: 0, read: null, l5: null, flags: 0, flagHits: 0 } });
});

test("decodes a track record summed past one document's count bound", () => {
  const payload = clone(indexPayload);
  payload.record.players = 1200000;
  expect(decodeMinutesIndex(payload).record.players).toBe(1200000);
});

test('refuses a record with more flag hits than flags', () => {
  const payload = clone(indexPayload);
  payload.record.flag_hits = 250;
  expect(() => decodeMinutesIndex(payload)).toThrow(
    'The minutes endpoint returned an invalid response at record.flag_hits.',
  );
});

test('decodes a finished document with its actual minutes and score', () => {
  const slate = decodeMinutesSlate(finishedSlate);
  expect(slate.date).toBe('2026-12-10');
  expect(slate.updatedAt).toBe('2026-12-10T16:35:00.000Z');
  expect(slate.finished).toBe(true);
  expect(slate.games).toEqual([
    { away: 'NYK', home: 'CHA', tipAt: '2026-12-11T00:00:00.000Z' },
    { away: 'CHI', home: 'ORL', tipAt: '2026-12-11T00:00:00.000Z' },
    { away: 'CLE', home: 'MIA', tipAt: '2026-12-11T00:30:00.000Z' },
  ]);
  expect(slate.teams.NYK.questionable).toEqual(['OG Anunoby']);
  expect(slate.teams.NYK.happened).toBe(1);
  expect(slate.teams.NYK.scenarios[1].plays).toEqual({ 'OG Anunoby': false });
  expect(slate.teams.NYK.scenarios[1].players[0]).toEqual({
    name: 'Jalen Brunson',
    start: true,
    min: 36,
    lo: 30,
    hi: 41,
    changed: false,
    l5: 36.4,
    why: '5 games without Anunoby+Clarkson avg 36.6; 12-06 38.4',
    actual: 36.6,
  });
  expect(slate.swings[0]).toEqual({
    team: 'CHI',
    out: 'Norman Powell',
    gainers: [
      { name: 'Jordan Hawkins', from: 9, to: 17 },
      { name: 'Buddy Hield', from: 20, to: 25 },
      { name: 'Noa Essengue', from: 13, to: 17 },
    ],
  });
  expect(slate.score).toEqual({ players: 251, read: 4.02, l5: 4.27, flags: 34, flagHits: 25 });
});

test('reads an absent actual as null before the games finish', () => {
  const slate = decodeMinutesSlate(tonightSlate);
  expect(slate.finished).toBe(false);
  expect(slate.score).toBeNull();
  expect(slate.teams.CHI.scenarios[0].players[0].actual).toBeNull();
  expect(slate.flags.map((flag) => [flag.team, flag.name, flag.gap])).toEqual([
    ['TOR', 'Allen Graves', -8],
    ['ATL', 'Jock Landale', 5.9],
    ['CHI', 'Noa Essengue', -4.7],
    ['TOR', 'Jamison Battle', -4.7],
  ]);
});

// The backend accepts exactly the form build.py writes: YYYY-MM-DDTHH:MM:SS±HH:MM.
test.each([
  '2026-12-10T11:35:00-05:00',
  '2026-12-10T16:35:00+00:00',
  '2026-12-10T22:05:00+05:30',
  '2026-12-11T06:34:00+13:59',
])('reads the update time %s as one instant', (updatedAt) => {
  const doc = clone(finishedSlate);
  doc.updated_at = updatedAt;
  expect(decodeMinutesSlate(doc).updatedAt).toBe('2026-12-10T16:35:00.000Z');
});

test.each([
  ['2026-12-10T11:35:00'],
  ['2026-12-10'],
  ['Dec 10, 11:35 AM ET'],
  ['2026-12-10T16:35:00Z'],
  ['2026-12-10T11:35:00-0500'],
  ['2026-12-10T11:35-05:00'],
  ['2026-12-10T11:35.5-05:00'],
  ['2026-12-10T11:35:00.5-05:00'],
  ['2026-12-10T11:35:00+00:00:00.5'],
  ['2026-W50-4T11:35:00-05:00'],
  ['2026-12-10 11:35:00-05:00'],
  ['2026-02-29T11:35:00-05:00'],
  ['0000-12-10T11:35:00-05:00'],
  ['2026-12-10T24:00:00-05:00'],
  ['2026-12-10T11:60:00-05:00'],
  ['2026-12-10T11:35:00+24:00'],
  ['2026-12-10T11:35:00-05:60'],
  ['2026-12-10T11:35:00-05:00 '],
])('refuses the update time %s', (updatedAt) => {
  const doc = clone(finishedSlate);
  doc.updated_at = updatedAt;
  expect(() => decodeMinutesSlate(doc)).toThrow(
    new Error('The minutes endpoint returned an invalid response at updated_at.'),
  );
});

test.each([
  [
    'a range that does not hold the read',
    (doc) => {
      doc.teams.CHI.scenarios[1].players[0].lo = 40;
    },
    'teams.CHI.scenarios[1].players[0].lo',
  ],
  [
    'minutes past 60',
    (doc) => {
      doc.teams.NYK.scenarios[0].players[2].hi = 61;
    },
    'teams.NYK.scenarios[0].players[2].hi',
  ],
  [
    'a scenario missing for a questionable combination',
    (doc) => {
      doc.teams.CLE.scenarios.pop();
    },
    'teams.CLE.scenarios',
  ],
  [
    'a scenario naming someone not questionable',
    (doc) => {
      doc.teams.NYK.scenarios[1].if = { 'Josh Hart': false };
    },
    'teams.NYK.scenarios[1].if',
  ],
  [
    'a scenario naming someone not questionable beside every questionable player',
    (doc) => {
      doc.teams.NYK.scenarios[1].if = { 'OG Anunoby': false, 'Josh Hart': false };
    },
    'teams.NYK.scenarios[1].if',
  ],
  [
    'two scenarios with the same case',
    (doc) => {
      doc.teams.CLE.scenarios[3].if = { ...doc.teams.CLE.scenarios[2].if };
    },
    'teams.CLE.scenarios',
  ],
  [
    'a questionable player named twice',
    (doc) => {
      doc.teams.NYK.questionable = ['OG Anunoby', 'OG Anunoby'];
    },
    'teams.NYK.questionable[1]',
  ],
  [
    'a happened index on a team with no questionable players',
    (doc) => {
      doc.teams.CHA.happened = 0;
    },
    'teams.CHA.happened',
  ],
  [
    'a game against a team that is not in the NBA',
    (doc) => {
      doc.games[0].away = 'XYZ';
    },
    'games[0].away',
  ],
  [
    'a flag gap past 1000 minutes',
    (doc) => {
      doc.flags[0].gap = 1001;
    },
    'flags[0].gap',
  ],
  [
    'a count past a million',
    (doc) => {
      doc.score.players = 1_000_001;
    },
    'score.players',
  ],
  [
    'a scenario 0 with a questionable player sitting',
    (doc) => {
      doc.teams.NYK.scenarios[0].if['OG Anunoby'] = false;
      doc.teams.NYK.scenarios[1].if['OG Anunoby'] = true;
    },
    'teams.NYK.scenarios[0].if',
  ],
  [
    'a happened index past the scenarios',
    (doc) => {
      doc.teams.NYK.happened = 2;
    },
    'teams.NYK.happened',
  ],
  [
    'a swing for a player who is not questionable',
    (doc) => {
      doc.swings[0].out = 'Josh Giddey';
    },
    'swings[0].out',
  ],
  [
    'a key that is not a tricode',
    (doc) => {
      doc.teams.chi = doc.teams.CHI;
    },
    'teams.chi',
  ],
  [
    'a string where a number belongs',
    (doc) => {
      doc.flags[0].gap = '-12.4';
    },
    'flags[0].gap',
  ],
])('refuses %s, naming the field', (_, corrupt, path) => {
  const doc = clone(finishedSlate);
  corrupt(doc);
  expect(() => decodeMinutesSlate(doc)).toThrow(
    new Error(`The minutes endpoint returned an invalid response at ${path}.`),
  );
});

test.each([
  [
    'a score',
    (doc) => {
      doc.score = { players: 251, read: 4.02, l5: 4.27, flags: 34, flag_hits: 25 };
    },
    'score',
  ],
  [
    'a happened index',
    (doc) => {
      doc.teams.CHI.happened = 0;
    },
    'teams.CHI.happened',
  ],
])('refuses %s before the date finishes', (_, corrupt, path) => {
  const doc = clone(tonightSlate);
  corrupt(doc);
  expect(() => decodeMinutesSlate(doc)).toThrow(
    new Error(`The minutes endpoint returned an invalid response at ${path}.`),
  );
});

describe('scenario selection', () => {
  const finished = decodeMinutesSlate(finishedSlate);
  const tonight = decodeMinutesSlate(tonightSlate);

  test('opens tonight with every questionable player playing', () => {
    const tor = tonight.teams.TOR;
    expect(initialToggles(tor, false)).toEqual({ 'Scottie Barnes': true, 'RJ Barrett': true });
    expect(selectScenario(tor, initialToggles(tor, false))).toBe(0);
  });

  test('opens a finished date on the case that happened', () => {
    expect(initialToggles(finished.teams.CLE, true)).toEqual({
      'Evan Mobley': true,
      'Meleek Thomas': false,
    });
    expect(selectScenario(finished.teams.CLE, initialToggles(finished.teams.CLE, true))).toBe(1);
    expect(selectScenario(finished.teams.NYK, initialToggles(finished.teams.NYK, true))).toBe(1);
  });

  test('a team with no questionable players has one case', () => {
    expect(initialToggles(finished.teams.CHA, true)).toEqual({});
    expect(selectScenario(finished.teams.CHA, {})).toBe(0);
  });

  test('each plays/sits combination selects its own scenario', () => {
    const cle = finished.teams.CLE;
    expect(selectScenario(cle, { 'Evan Mobley': false })).toBe(2);
    expect(selectScenario(cle, { 'Evan Mobley': false, 'Meleek Thomas': false })).toBe(3);
  });

  test("a sitting player's teammates take his minutes", () => {
    const chi = tonight.teams.CHI;
    const hawkins = (index) =>
      chi.scenarios[index].players.find((player) => player.name === 'Jordan Hawkins').min;
    expect(hawkins(selectScenario(chi, { 'Norman Powell': true }))).toBe(6);
    expect(hawkins(selectScenario(chi, { 'Norman Powell': false }))).toBe(20);
  });
});

describe('team rows', () => {
  const finished = decodeMinutesSlate(finishedSlate);
  const tonight = decodeMinutesSlate(tonightSlate);
  const brief = (rows) =>
    rows.map(({ player, sits, questionable, gain }) => [
      player.name,
      player.min,
      sits,
      questionable,
      gain,
    ]);

  test('with everyone playing, the lineup is scenario 0 and nobody gains', () => {
    expect(
      brief(teamRows(tonight.teams.TOR, { 'Scottie Barnes': true, 'RJ Barrett': true })),
    ).toEqual([
      ['Scottie Barnes', 35, false, true, 0],
      ["Ja'Kobe Walter", 34, false, false, 0],
      ['Immanuel Quickley', 33, false, false, 0],
      ['Jakob Poeltl', 30, false, false, 0],
      ['RJ Barrett', 30, false, true, 0],
      ['Jamal Shead', 21, false, false, 0],
      ['Jamison Battle', 19, false, false, 0],
      ['Alijah Martin', 16, false, false, 0],
      ['Allen Graves', 15, false, false, 0],
      ['Nate Bittle', 5, false, false, 0],
    ]);
  });

  test('a sitting player keeps his place, teammates show their gain, and new players come last', () => {
    expect(brief(teamRows(tonight.teams.TOR, { 'RJ Barrett': false }))).toEqual([
      ['Scottie Barnes', 37, false, true, 2],
      ["Ja'Kobe Walter", 34, false, false, 0],
      ['Immanuel Quickley', 34, false, false, 1],
      ['Jakob Poeltl', 32, false, false, 2],
      ['RJ Barrett', 30, true, true, 0],
      ['Jamal Shead', 25, false, false, 4],
      ['Jamison Battle', 25, false, false, 6],
      ['Alijah Martin', 19, false, false, 3],
      ['Allen Graves', 22, false, false, 7],
      ['Nate Bittle', 7, false, false, 2],
      ['Kyle Anderson', 5, false, false, 5],
    ]);
  });

  test('a gain under a minute is not shown', () => {
    const doc = JSON.parse(JSON.stringify(tonightSlate));
    const sits = doc.teams.TOR.scenarios.find(
      (scenario) => scenario.if['Scottie Barnes'] && !scenario.if['RJ Barrett'],
    );
    sits.players.find((player) => player.name === "Ja'Kobe Walter").min = 34.9;
    sits.players.find((player) => player.name === 'Immanuel Quickley').min = 34;
    const rows = teamRows(decodeMinutesSlate(doc).teams.TOR, { 'RJ Barrett': false });
    const gain = (name) => rows.find((row) => row.player.name === name).gain;
    expect(gain("Ja'Kobe Walter")).toBe(0);
    expect(gain('Immanuel Quickley')).toBe(1);
  });

  test('a case with no read keeps only the questionable players', () => {
    expect(
      brief(teamRows(finished.teams.CLE, { 'Evan Mobley': false, 'Meleek Thomas': true })),
    ).toEqual([
      ['Evan Mobley', 28, true, true, 0],
      ['Meleek Thomas', 16, false, true, 0],
    ]);
  });

  test("rows carry the selected case's actual minutes; a sitting player has none", () => {
    const nyk = teamRows(finished.teams.NYK, { 'OG Anunoby': false });
    expect(nyk.map(({ player }) => [player.name, player.actual])).toEqual([
      ['Jalen Brunson', 36.6],
      ['Karl-Anthony Towns', 37.6],
      ['Josh Hart', 26.9],
      ['OG Anunoby', null],
      ['Mikal Bridges', 33.2],
      ['Landry Shamet', 34.9],
      ['Miles McBride', 30.2],
      ['Andre Drummond', 10.4],
      ['Mohamed Diawara', 12],
      ['Jose Alvarado', 11.4],
      ['James Wiseman', 0],
      ['Pacôme Dadiet', 3.7],
    ]);
  });

  test('a player read at zero keeps his row only when he played', () => {
    const doc = clone(finishedSlate);
    const dadiet = doc.teams.NYK.scenarios[1].players.find((p) => p.name === 'Pacôme Dadiet');
    Object.assign(dadiet, { min: 0, lo: 0 });
    const names = () =>
      teamRows(decodeMinutesSlate(doc).teams.NYK, { 'OG Anunoby': false }).map(
        ({ player }) => player.name,
      );
    expect(names()).toContain('Pacôme Dadiet');
    dadiet.actual = 0;
    expect(names()).not.toContain('Pacôme Dadiet');
  });
});

test('fetches one date and reads a 404 as no document', async () => {
  apiClient.get.mockResolvedValueOnce({ data: finishedSlate });
  await expect(fetchMinutesSlate('2026-12-10')).resolves.toMatchObject({ date: '2026-12-10' });
  expect(apiClient.get).toHaveBeenCalledWith('/api/minutes/slates/2026-12-10', {
    signal: undefined,
  });

  apiClient.get.mockRejectedValueOnce({ response: { status: 404 } });
  await expect(fetchMinutesSlate('2026-12-11')).resolves.toBeNull();
});

test('refuses a document for another date than the one asked', async () => {
  apiClient.get.mockResolvedValueOnce({ data: finishedSlate });
  await expect(fetchMinutesSlate('2026-12-11')).rejects.toThrow(
    'The minutes endpoint returned an invalid response at date.',
  );
});

// Players ruled out (crf04/statsplus#545): optional, absent on older documents.
test("decodes each team's out players, and reads an absent list as empty", () => {
  const tonight = decodeMinutesSlate(tonightSlate);
  expect(tonight.teams.CHI.out).toEqual([
    { name: 'Ayo Dosunmu', reason: 'Right Calf Strain', missed: 0, l5: 27.4 },
    { name: 'Lonzo Ball', reason: 'Left Knee Surgery', missed: null, l5: null },
  ]);
  expect(tonight.teams.PHX.out).toEqual([]);
  expect(tonight.teams.ATL.out).toEqual([]);
  const finished = decodeMinutesSlate(finishedSlate);
  expect(Object.values(finished.teams).map((team) => team.out)).toEqual(
    Object.keys(finished.teams).map(() => []),
  );
});

test('reads out players at the edges of their limits', () => {
  const doc = clone(tonightSlate);
  doc.teams.CHI.out = Array.from({ length: 25 }, (_, i) => ({
    name: i === 0 ? 'x'.repeat(80) : `Player ${i}`,
    reason: i === 0 ? 'r'.repeat(120) : '',
    missed: i === 0 ? 6 : 7,
    l5: i === 0 ? 60 : null,
  }));
  expect(decodeMinutesSlate(doc).teams.CHI.out).toHaveLength(25);
});

test.each([
  ['an out list that is not a list', () => ({}), 'teams.CHI.out'],
  [
    'more than 25 out players',
    (out) => Array.from({ length: 26 }, (_, i) => ({ ...out[0], name: `P${i}` })),
    'teams.CHI.out',
  ],
  ['an entry that is not an object', () => [7], 'teams.CHI.out[0]'],
  ['an empty name', (out) => [{ ...out[0], name: '' }], 'teams.CHI.out[0].name'],
  [
    'a name past 80 characters',
    (out) => [{ ...out[0], name: 'x'.repeat(81) }],
    'teams.CHI.out[0].name',
  ],
  ['a repeated name', (out) => [out[0], { ...out[1], name: out[0].name }], 'teams.CHI.out[1].name'],
  [
    'a reason past 120 characters',
    (out) => [{ ...out[0], reason: 'r'.repeat(121) }],
    'teams.CHI.out[0].reason',
  ],
  ['a missing reason', (out) => [{ ...out[0], reason: undefined }], 'teams.CHI.out[0].reason'],
  ['a name that is not text', (out) => [{ ...out[0], name: 7 }], 'teams.CHI.out[0].name'],
  [
    'a missing missed count',
    (out) => [{ ...out[1], missed: undefined }],
    'teams.CHI.out[0].missed',
  ],
  ['missing last-five minutes', (out) => [{ ...out[0], l5: undefined }], 'teams.CHI.out[0].l5'],
  [
    'a G League assignment',
    (out) => [{ ...out[0], reason: 'G League - Two-Way' }],
    'teams.CHI.out[0].reason',
  ],
  [
    'a questionable player',
    (out) => [{ ...out[0], name: 'Norman Powell' }],
    'teams.CHI.out[0].name',
  ],
  [
    'a player read to play',
    (out) => [{ ...out[0], name: 'Jordan Hawkins' }],
    'teams.CHI.out[0].name',
  ],
  [
    'a missed count past a million',
    (out) => [{ ...out[0], missed: 1_000_001 }],
    'teams.CHI.out[0].missed',
  ],
  ['negative last-five minutes', (out) => [{ ...out[0], l5: -0.5 }], 'teams.CHI.out[0].l5'],
  ['a negative missed count', (out) => [{ ...out[0], missed: -1 }], 'teams.CHI.out[0].missed'],
  ['a fractional missed count', (out) => [{ ...out[0], missed: 1.5 }], 'teams.CHI.out[0].missed'],
  ['last-five minutes past 60', (out) => [{ ...out[0], l5: 60.5 }], 'teams.CHI.out[0].l5'],
  ['last-five minutes as text', (out) => [{ ...out[0], l5: '27' }], 'teams.CHI.out[0].l5'],
  [
    'last-five minutes with no games this season',
    (out) => [{ ...out[1], l5: 10 }],
    'teams.CHI.out[0].l5',
  ],
  [
    'last-five minutes after 7 games out',
    (out) => [{ ...out[0], missed: 7 }],
    'teams.CHI.out[0].l5',
  ],
])('refuses %s, naming the field', (_, corrupt, path) => {
  const doc = clone(tonightSlate);
  doc.teams.CHI.out = corrupt(doc.teams.CHI.out);
  expect(() => decodeMinutesSlate(doc)).toThrow(
    new Error(`The minutes endpoint returned an invalid response at ${path}.`),
  );
});

test('a player read at 0 minutes may be out', () => {
  const doc = clone(tonightSlate);
  const players = doc.teams.CHI.scenarios[1].players;
  players.push({ ...players[0], name: 'Dalen Terry', min: 0, lo: 0 });
  doc.teams.CHI.out[0].name = 'Dalen Terry';
  expect(decodeMinutesSlate(doc).teams.CHI.out[0].name).toBe('Dalen Terry');
});

// Each exclusion alone: questionable with no read, or read above 0 in one scenario only.
test.each([
  [
    'questionable and in no scenario',
    (chi) => {
      chi.scenarios[0].players = chi.scenarios[0].players.filter((p) => p.name !== 'Norman Powell');
      return 'Norman Powell';
    },
  ],
  [
    'read above 0 in scenario 0 only',
    (chi) => {
      chi.scenarios[0].players.push({
        ...chi.scenarios[0].players[0],
        name: 'Coby Black',
        min: 8,
        lo: 2,
      });
      return 'Coby Black';
    },
  ],
  [
    'read above 0 in the last scenario only',
    (chi) => {
      const last = chi.scenarios.at(-1).players;
      last.push({ ...last[0], name: 'Coby Black', min: 8, lo: 2 });
      return 'Coby Black';
    },
  ],
])('refuses an out player who is %s', (_, place) => {
  const doc = clone(tonightSlate);
  doc.teams.CHI.out[0].name = place(doc.teams.CHI);
  expect(() => decodeMinutesSlate(doc)).toThrow(
    new Error('The minutes endpoint returned an invalid response at teams.CHI.out[0].name.'),
  );
});

// The signed-out preview (crf04/statsplus#639).
test("decodes the preview: tonight's one game, its questionable names and last night", () => {
  const preview = decodeMinutesPreview(previewPayload());
  expect(preview.tonight.games).toBe(11);
  expect(preview.tonight.questionable).toEqual({ MIA: ['Pelle Larsson'], CHI: ['Norman Powell'] });
  expect(preview.tonight.slate.date).toBe('2026-12-14');
  expect(preview.tonight.slate.games).toEqual([
    { away: 'MIA', home: 'CHI', tipAt: '2026-12-15T01:00:00.000Z' },
  ]);
  expect(Object.keys(preview.tonight.slate.teams)).toEqual(['MIA', 'CHI']);
  expect(preview.tonight.slate.teams.CHI.scenarios.map(({ plays }) => plays)).toEqual([{}]);
  expect(preview.tonight.slate.flags.map((flag) => flag.name)).toEqual(['Noa Essengue']);
  expect(preview.lastFinished.date).toBe('2026-12-10');
  expect(preview.lastFinished.teams.NYK.happened).toBe(1);
});

test('decodes a preview with nothing tonight, and with nothing stored', () => {
  const payload = previewPayload();
  payload.tonight = null;
  expect(decodeMinutesPreview(payload).tonight).toBeNull();
  expect(decodeMinutesPreview(payload).lastFinished.date).toBe('2026-12-10');
  expect(decodeMinutesPreview({ tonight: null, last_finished: null })).toEqual({
    tonight: null,
    lastFinished: null,
  });
});

test.each([
  ['an absent tonight', (p) => delete p.tonight, 'tonight'],
  ['an absent last night', (p) => delete p.last_finished, 'last_finished'],
  [
    'a finished tonight',
    (p) => Object.assign(p.tonight.slate, { finished: true }),
    'tonight.slate.finished',
  ],
  [
    'a second game tonight',
    (p) => p.tonight.slate.games.push({ away: 'TOR', home: 'CHA', tip_at: null }),
    'tonight.slate.games',
  ],
  [
    'a team from another game',
    (p) => {
      p.tonight.slate.teams.TOR = p.tonight.slate.teams.MIA;
    },
    'tonight.slate.teams.TOR',
  ],
  [
    'a team that keeps its cases',
    (p) => {
      const players = p.tonight.slate.teams.CHI.scenarios[0].players;
      p.tonight.slate.teams.CHI.questionable = ['Norman Powell'];
      p.tonight.slate.teams.CHI.scenarios = [
        { if: { 'Norman Powell': true }, players },
        { if: { 'Norman Powell': false }, players },
      ];
    },
    'tonight.slate.teams.CHI.questionable',
  ],
  [
    "another game's flag",
    (p) => p.tonight.slate.flags.push({ ...p.tonight.slate.flags[0], team: 'TOR' }),
    'tonight.slate.flags[1].team',
  ],
  [
    'a swing',
    (p) => p.tonight.slate.swings.push({ team: 'CHI', out: 'Norman Powell', gainers: [] }),
    'tonight.slate.swings[0].out',
  ],
  [
    'questionable names for a team without a read',
    (p) => Object.assign(p.tonight.questionable, { TOR: [] }),
    'tonight.questionable',
  ],
  [
    'questionable names missing a team',
    (p) => delete p.tonight.questionable.MIA,
    'tonight.questionable',
  ],
  [
    'a questionable name that is not text',
    (p) => p.tonight.questionable.CHI.push(7),
    'tonight.questionable.CHI[1]',
  ],
  ['no games in the night', (p) => Object.assign(p.tonight, { games: 0 }), 'tonight.games'],
  [
    'an unfinished last night',
    (p) => {
      Object.assign(p.last_finished, { finished: false, score: null });
      Object.values(p.last_finished.teams).forEach((team) => (team.happened = null));
    },
    'last_finished.finished',
  ],
  [
    'a bad last-night field',
    (p) => (p.last_finished.games[0].away = 'XXX'),
    'last_finished.games[0].away',
  ],
])('refuses a preview with %s', (_, edit, path) => {
  const payload = previewPayload();
  edit(payload);
  expect(() => decodeMinutesPreview(payload)).toThrow(
    new Error(`The minutes endpoint returned an invalid response at ${path}.`),
  );
});

test('fetches the preview for the game a link names, or for none', async () => {
  apiClient.get.mockResolvedValue({ data: previewPayload() });
  const { signal } = new AbortController();

  await expect(fetchMinutesPreview('MIA-CHI', { signal })).resolves.toMatchObject({
    tonight: { games: 11 },
  });
  expect(apiClient.get).toHaveBeenLastCalledWith('/api/minutes/preview', {
    signal,
    params: { game: 'MIA-CHI' },
  });
  await fetchMinutesPreview(null, { signal });
  expect(apiClient.get).toHaveBeenLastCalledWith('/api/minutes/preview', { signal, params: {} });
});
