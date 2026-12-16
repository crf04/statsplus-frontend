import { formatPercent, formatNumber } from './numberUtils';

export const playByPlayGroups = [
  {
    label: 'Scoring',
    columns: [
      { key: 'PBP_SHOT_QUALITY', label: 'Shot quality', width: '104px', max: 1.5 },
      { key: 'PBP_SELF_FG_PCT', label: 'Unassisted FG%', width: '124px', max: 1 },
      { key: 'PBP_PUTBACK_PTS', label: 'Putback points', width: '120px' },
      { key: 'PBP_SECOND_CHANCE_PTS', label: 'Second chance points', width: '160px' },
      { key: 'PBP_AVG_2PT_DISTANCE', label: '2PT distance', width: '105px', unit: 'ft' },
      { key: 'PBP_AVG_3PT_DISTANCE', label: '3PT distance', width: '105px', unit: 'ft' },
      { key: 'PBP_SELF_OREB', label: 'Own misses rebounded', width: '166px' },
    ],
  },
  {
    label: 'Playmaking',
    columns: [
      { key: 'PBP_AST_POINTS', label: 'Assist points', width: '108px' },
      { key: 'PBP_LIVE_TOV', label: 'Live ball turnovers', width: '140px' },
      { key: 'PBP_DEAD_TOV', label: 'Dead ball turnovers', width: '146px' },
      { key: 'PBP_BAD_PASS_TOV', label: 'Bad pass turnovers', width: '145px' },
      { key: 'PBP_LOST_BALL_TOV', label: 'Lost ball turnovers', width: '142px' },
    ],
  },
  {
    label: 'Fouls',
    columns: [
      { key: 'PBP_SHOOTING_FOULS_DRAWN', label: 'Shooting fouls drawn', width: '156px' },
      { key: 'PBP_2PT_FOULS_DRAWN', label: '2PT fouls drawn', width: '124px' },
      { key: 'PBP_3PT_FOULS_DRAWN', label: '3PT fouls drawn', width: '124px' },
      { key: 'PBP_AND_ONE_PCT', label: 'And-one frequency', width: '144px', max: 1 },
      { key: 'PBP_PENALTY_PTS', label: 'Penalty points', width: '120px' },
    ],
  },
  {
    label: 'Defense',
    columns: [
      { key: 'PBP_BAD_PASS_STL', label: 'Bad pass steals', width: '124px' },
      { key: 'PBP_LOST_BALL_STL', label: 'Lost ball steals', width: '124px' },
      { key: 'PBP_RECOVERED_BLK', label: 'Blocks recovered', width: '136px' },
    ],
  },
];

export const playByPlayColumns = playByPlayGroups.flatMap((group) => group.columns);

export const playByPlayFilterLabels = Object.fromEntries(
  playByPlayColumns.map(({ key, label, max, unit }) => [
    key,
    label + (max ? ' (fraction)' : unit ? ' (ft)' : ''),
  ]),
);

export function formatPlayByPlay(column, value, summary = false) {
  if (value == null) return '–';
  if (column.max) return formatPercent(value, 1);
  if (column.unit) return formatNumber(value, 1) + ' ' + column.unit;
  return summary ? formatNumber(value, 1) : String(value);
}

export function decodePlayByPlay(row, summary = false) {
  if (!row || !playByPlayColumns.some(({ key }) => Object.hasOwn(row, key))) return row;
  const result = { ...row };
  const total = row.PBP_COVERAGE?.TOTAL;
  const coverage = summary && Number.isInteger(total) && total >= 0 ? { TOTAL: total } : null;
  for (const { key, max, unit } of playByPlayColumns) {
    if (!Object.hasOwn(row, key)) continue;
    const value = row[key];
    const valid =
      Number.isFinite(value) &&
      value >= 0 &&
      (max ? value <= max : unit === 'ft' || summary || Number.isInteger(value));
    if (coverage) {
      const n = row.PBP_COVERAGE[key];
      if (Number.isInteger(n) && n >= 0 && n <= total) coverage[key] = n;
    }
    result[key] = valid && (!summary || coverage?.[key] > 0) ? value : null;
  }
  if (summary) result.PBP_COVERAGE = coverage;
  return result;
}
