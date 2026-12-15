export const playByPlayColumns = [
  { key: 'PBP_SHOT_QUALITY', label: 'Shot quality', width: '104px', max: 1.5 },
  { key: 'PBP_SELF_FG_PCT', label: 'Unassisted FG%', width: '124px', max: 1 },
  { key: 'PBP_AST_POINTS', label: 'Assist points', width: '108px' },
  { key: 'PBP_SHOOTING_FOULS_DRAWN', label: 'Shooting fouls drawn', width: '156px' },
];

export function decodePlayByPlay(row, summary = false) {
  if (!row || !playByPlayColumns.some(({ key }) => Object.hasOwn(row, key))) return row;
  const result = { ...row };
  const total = row.PBP_COVERAGE?.TOTAL;
  const coverage = summary && Number.isInteger(total) && total >= 0 ? { TOTAL: total } : null;
  for (const { key, max } of playByPlayColumns) {
    const value = row[key];
    const valid =
      Number.isFinite(value) &&
      value >= 0 &&
      (max ? value <= max : summary || Number.isInteger(value));
    if (coverage) {
      const n = row.PBP_COVERAGE[key];
      if (Number.isInteger(n) && n >= 0 && n <= total) coverage[key] = n;
    }
    result[key] = valid && (!summary || coverage?.[key] > 0) ? value : null;
  }
  if (summary) result.PBP_COVERAGE = coverage;
  return result;
}
