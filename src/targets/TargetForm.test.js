import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import TargetForm, { describeDraft, targetDraftToRequest, targetToDraft } from './TargetForm';
import { fetchDietBaselines } from './targetsApi';
jest.mock('./targetsApi', () => ({ fetchDietBaselines: jest.fn() }));
jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, loading: false }),
}));
const target = {
  opponent: 'OKC',
  note: '',
  qualifiers: [
    { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', threshold: 0.4 },
  ],
};
function Form() {
  const [draft, setDraft] = useState(targetToDraft(target));
  return (
    <TargetForm
      draft={draft}
      onChange={(patch) => setDraft({ ...draft, ...patch })}
      onSubmit={() => {}}
    />
  );
}
test('the shared qualifier slider reads the league tick, flips its side and nudges by one percent', async () => {
  fetchDietBaselines.mockResolvedValue({ shares: { shot_zones: { 'Corner 3': 0.23 } } });
  render(<Form />);
  expect(await screen.findByText('league 23%')).toBeVisible();
  const slider = screen.getByRole('slider', { name: 'Qualifier 1 threshold percent' });
  expect(slider).toHaveAttribute('max', '60');
  expect(slider).toHaveValue('40');
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(slider).toHaveValue('41');
  fireEvent.click(screen.getByRole('button', { name: 'At or above; switch to at or below' }));
  expect(screen.getByRole('button', { name: 'At or below; switch to at or above' })).toBeVisible();
  expect(slider.closest('.target-slider-row')).toHaveClass('is-at-or-below');
  fireEvent.change(slider, { target: { value: '60' } });
  expect(slider).toHaveAttribute('max', '70');
});

test('changing the slice moves its league tick and an absent baseline never becomes zero', async () => {
  fetchDietBaselines.mockResolvedValue({
    shares: { shot_zones: { 'Corner 3': 0.23, 'Mid-Range': 0.61, 'Restricted Area': null } },
  });
  render(<Form />);
  expect(await screen.findByText('league 23%')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Qualifier 1 slice'), { target: { value: 'Mid-Range' } });
  expect(screen.getByText('league 61%')).toBeVisible();
  expect(screen.getByRole('slider', { name: /threshold percent/ })).toHaveAttribute('max', '70');
  fireEvent.change(screen.getByLabelText('Qualifier 1 slice'), {
    target: { value: 'Restricted Area' },
  });
  expect(screen.queryByText(/^league /)).not.toBeInTheDocument();
  expect(screen.getByRole('slider', { name: /threshold percent/ })).toHaveValue('40');
});

test('a pointer threshold is displayed at the precision that will be saved', async () => {
  fetchDietBaselines.mockResolvedValue({ shares: {} });
  render(<Form />);
  fireEvent.change(screen.getByRole('slider', { name: /threshold percent/ }), {
    target: { value: '25.930123' },
  });
  expect(screen.getByRole('slider', { name: /threshold percent/ })).toHaveValue('25.9');
  expect(screen.getByText('25.9%')).toBeVisible();
});

test('nudging a threshold below zero keeps it at zero', async () => {
  fetchDietBaselines.mockResolvedValue({ shares: {} });
  render(<Form />);
  const slider = screen.getByRole('slider', { name: /threshold percent/ });
  fireEvent.change(slider, { target: { value: '0' } });
  fireEvent.keyDown(slider, { key: 'ArrowLeft' });
  expect(screen.getByText('0%')).toBeVisible();
  expect(screen.queryByText('-1%')).not.toBeInTheDocument();
});

const withPosition = {
  ...target,
  qualifiers: [
    { base: 'position', groups: ['Wing', 'Big'] },
    ...target.qualifiers,
    { base: 'season_average', stat: '3PA', comparator: 'at_or_above', threshold: 0.3 },
  ],
};

test('a stored Position and Average Qualifier become the toggle and a row, and go back out as they came', () => {
  const draft = targetToDraft(withPosition);
  expect(draft.positions).toEqual(['Wing', 'Big']);
  expect(draft.qualifiers).toEqual([
    { base: 'shot_zones', sliceKey: 'Corner 3', comparator: 'at_or_above', thresholdPercent: '40' },
    { base: 'season_average', stat: '3PA', comparator: 'at_or_above', thresholdText: '0.3' },
  ]);
  expect(targetDraftToRequest(draft).qualifiers).toEqual(withPosition.qualifiers);
});

test('no Position selected sends none, and a Position alone is a complete draft', () => {
  const draft = { ...targetToDraft(target), positions: [] };
  expect(targetDraftToRequest(draft).qualifiers.map(({ base }) => base)).toEqual(['shot_zones']);
  const onlyPosition = { ...draft, positions: ['Big'], qualifiers: [] };
  expect(describeDraft(onlyPosition)).toMatchObject({
    valid: true,
    request: { qualifiers: [{ base: 'position', groups: ['Big'] }] },
  });
  expect(describeDraft({ ...onlyPosition, positions: [] })).toEqual({
    valid: false,
    problem: 'Add at least one Qualifier before saving.',
  });
});

test.each(['', '-1', 'abc', '1000.01', '1e9'])(
  'an average threshold of %p keeps the draft unsaveable',
  (text) => {
    const draft = targetToDraft(withPosition);
    draft.qualifiers[1].thresholdText = text;
    expect(describeDraft(draft)).toEqual({
      valid: false,
      problem: 'Every season average threshold must be a number from 0 to 1000.',
    });
  },
);

test('toggling a Position, then a Season average row, edits the draft the way a user does', () => {
  fetchDietBaselines.mockResolvedValue({ shares: {} });
  let latest;
  function Probe() {
    const [draft, setDraft] = useState(targetToDraft(target));
    latest = draft;
    return (
      <TargetForm
        draft={draft}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        onSubmit={() => {}}
      />
    );
  }
  render(<Probe />);
  const big = screen.getByRole('button', { name: 'Big' });
  expect(big).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(big);
  fireEvent.click(screen.getByRole('button', { name: 'Wing' }));
  expect(big).toHaveAttribute('aria-pressed', 'true');
  expect(targetDraftToRequest(latest).qualifiers[0]).toEqual({
    base: 'position',
    groups: ['Wing', 'Big'],
  });
  fireEvent.click(big);
  expect(targetDraftToRequest(latest).qualifiers[0]).toEqual({
    base: 'position',
    groups: ['Wing'],
  });

  fireEvent.change(screen.getByLabelText('Qualifier 1 diet base'), {
    target: { value: 'season_average' },
  });
  fireEvent.change(screen.getByLabelText('Qualifier 1 stat'), { target: { value: '3PA/36' } });
  fireEvent.change(screen.getByLabelText('Qualifier 1 threshold'), { target: { value: '2.5' } });
  fireEvent.click(screen.getByRole('button', { name: 'At or above; switch to at or below' }));
  expect(targetDraftToRequest(latest).qualifiers.slice(1)).toEqual([
    { base: 'season_average', stat: '3PA/36', comparator: 'at_or_below', threshold: 2.5 },
  ]);
  expect(screen.getByText('per 36 min average')).toBeVisible();
});

test('an Average threshold keeps its own precision through the save and edit roundtrip', () => {
  const stored = {
    ...target,
    qualifiers: [
      { base: 'season_average', stat: '3PA/36', comparator: 'at_or_below', threshold: 0.004 },
    ],
  };
  const draft = targetToDraft(stored);
  expect(draft.qualifiers[0].thresholdText).toBe('0.004');
  expect(targetDraftToRequest(draft).qualifiers).toEqual(stored.qualifiers);
  // Typed with surrounding space and a trailing zero, it is still the number typed.
  draft.qualifiers[0].thresholdText = ' 0.0040 ';
  expect(targetDraftToRequest(draft).qualifiers[0].threshold).toBe(0.004);
});

test('an Average threshold of 1000 keeps the draft saveable and the field says its ceiling', () => {
  const draft = targetToDraft(withPosition);
  draft.qualifiers[1].thresholdText = '1000';
  expect(describeDraft(draft).valid).toBe(true);
  expect(targetDraftToRequest(draft).qualifiers[2].threshold).toBe(1000);
  fetchDietBaselines.mockResolvedValue({ shares: {} });
  function Stored() {
    const [current, setCurrent] = useState(draft);
    return (
      <TargetForm
        draft={current}
        onChange={(patch) => setCurrent({ ...current, ...patch })}
        onSubmit={() => {}}
      />
    );
  }
  render(<Stored />);
  expect(screen.getByLabelText('Qualifier 2 threshold')).toHaveAttribute('max', '1000');
});

test('a Qualifier of a base this page does not know opens read-only and is saved as stored', () => {
  const stored = {
    ...target,
    qualifiers: [
      { base: 'rebound_types', sliceKey: 'Contested', comparator: 'at_or_below', threshold: 0.123 },
      ...target.qualifiers,
    ],
  };
  fetchDietBaselines.mockResolvedValue({ shares: {} });
  function Stored() {
    const [draft, setDraft] = useState(targetToDraft(stored));
    return (
      <TargetForm
        draft={draft}
        onChange={(patch) => setDraft({ ...draft, ...patch })}
        onSubmit={() => {}}
      />
    );
  }
  render(<Stored />);
  expect(screen.getByLabelText('Qualifier 1, read-only')).toHaveTextContent('Contested ≤ 12.3%');
  expect(screen.queryByLabelText('Qualifier 1 slice')).not.toBeInTheDocument();
  // The known row beside it is still editable.
  expect(screen.getByLabelText('Qualifier 2 slice')).toBeEnabled();
  const { valid, request } = describeDraft(targetToDraft(stored));
  expect(valid).toBe(true);
  expect(request.qualifiers).toEqual(stored.qualifiers);
});

const manyRows = (count) =>
  Array.from({ length: count }, () => ({
    base: 'shot_zones',
    sliceKey: 'Corner 3',
    comparator: 'at_or_above',
    thresholdPercent: '40',
  }));

test('the ten Qualifier limit counts the Position, in the draft and in the controls', () => {
  expect(
    describeDraft({ ...targetToDraft(target), positions: ['Big'], qualifiers: manyRows(10) }),
  ).toEqual({
    valid: false,
    problem: 'A Target holds at most 10 Qualifiers, counting its Position.',
  });
  expect(
    describeDraft({ ...targetToDraft(target), positions: ['Big'], qualifiers: manyRows(9) }).valid,
  ).toBe(true);

  fetchDietBaselines.mockResolvedValue({ shares: {} });
  function Draft({ positions, rows }) {
    const [draft, setDraft] = useState({
      ...targetToDraft(target),
      positions,
      qualifiers: manyRows(rows),
    });
    return (
      <TargetForm
        draft={draft}
        onChange={(patch) => setDraft({ ...draft, ...patch })}
        onSubmit={() => {}}
      />
    );
  }
  // Nine rows and a Position is ten: no more rows.
  const { unmount } = render(<Draft positions={['Big']} rows={9} />);
  fireEvent.click(screen.getByRole('button', { name: '+ and' }));
  expect(screen.getByRole('button', { name: 'a Qualifier' })).toBeDisabled();
  unmount();
  // Ten rows and no Position: the Position cannot be added, but can be left alone.
  const second = render(<Draft positions={[]} rows={10} />);
  for (const group of ['Guard', 'Wing', 'Big'])
    expect(screen.getByRole('button', { name: group })).toBeDisabled();
  second.unmount();
  // Eight rows and a Position leaves room for one more.
  render(<Draft positions={['Big']} rows={8} />);
  fireEvent.click(screen.getByRole('button', { name: '+ and' }));
  expect(screen.getByRole('button', { name: 'a Qualifier' })).toBeEnabled();
});

// Opponent transport is exercised in its own API/hook tests.
jest.mock('./opponentContextApi', () => ({
  ...jest.requireActual('./opponentContextApi'),
  fetchOpponentProfile: () => new Promise(() => {}),
}));

test('a Season average row offers the play-by-play stats by name, each with its unit', () => {
  fetchDietBaselines.mockResolvedValue({ shares: {} });
  let latest;
  function Probe() {
    const [draft, setDraft] = useState(targetToDraft(target));
    latest = draft;
    return (
      <TargetForm
        draft={draft}
        onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
        onSubmit={() => {}}
      />
    );
  }
  render(<Probe />);
  fireEvent.change(screen.getByLabelText('Qualifier 1 diet base'), {
    target: { value: 'season_average' },
  });
  const stat = screen.getByLabelText('Qualifier 1 stat');
  const group = stat.querySelector('optgroup[label="Play-by-play"]');
  expect(
    [...group.querySelectorAll('option')].map((option) => [option.value, option.text]),
  ).toEqual([
    ['xEFG%', 'Shot quality'],
    ['UAST_FG%', 'Unassisted FG%'],
    ['AND1%', 'And-one frequency'],
    ['2PT_DIST', '2PT distance'],
    ['3PT_DIST', '3PT distance'],
    ['SFD', 'Shooting fouls drawn'],
    ['2PT_SFD', '2PT fouls drawn'],
    ['3PT_SFD', '3PT fouls drawn'],
    ['AST_PTS', 'Assist points'],
    ['PUTBACK_PTS', 'Putback points'],
    ['2ND_CH_PTS', 'Second chance points'],
    ['PEN_PTS', 'Penalty points'],
    ['SELF_OREB', 'Own misses rebounded'],
    ['LIVE_TOV', 'Live ball turnovers'],
    ['DEAD_TOV', 'Dead ball turnovers'],
    ['BP_TOV', 'Bad pass turnovers'],
    ['LB_TOV', 'Lost ball turnovers'],
    ['BP_STL', 'Bad pass steals'],
    ['LB_STL', 'Lost ball steals'],
    ['REC_BLK', 'Blocks recovered'],
  ]);
  // The play-by-play stats are offered only under their own group.
  expect(stat.querySelectorAll('option[value="SFD"]')).toHaveLength(1);

  fireEvent.change(stat, { target: { value: 'SFD' } });
  fireEvent.change(screen.getByLabelText('Qualifier 1 threshold'), { target: { value: '5' } });
  expect(screen.getByText('per game average')).toBeVisible();
  expect(targetDraftToRequest(latest).qualifiers).toEqual([
    { base: 'season_average', stat: 'SFD', comparator: 'at_or_above', threshold: 5 },
  ]);
  fireEvent.change(stat, { target: { value: 'UAST_FG%' } });
  expect(screen.getByText('percent average')).toBeVisible();
  fireEvent.change(stat, { target: { value: '2PT_DIST' } });
  expect(screen.getByText('feet average')).toBeVisible();
});
