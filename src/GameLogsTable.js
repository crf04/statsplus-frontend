import React, { useState } from 'react';
import { Card } from 'react-bootstrap';
import './GameLogFilter.css';
import AppliedFilters from './AppliedFilters';
import PlayByPlayChart from './PlayByPlayChart';
import { formatPlayByPlay } from './playByPlay';
import { numericOrZero, toFiniteNumber } from './numberUtils';
import { formatGameLogDate } from './calendarDate';
import {
  TRACKING_COLUMNS,
  groupsFor,
  isMerged,
  trackingText,
  useVariant,
} from './trackingPrototype/mode';

function PlayByPlaySummary({ averages, group }) {
  const has = (metric) => group.columns.some(({ key }) => key === metric);
  return (
    <div className="pbp-summary">
      <table aria-label="Play-by-play averages">
        <thead>
          <tr>
            <th scope="col">Metric</th>
            <th scope="col">Filtered</th>
            <th scope="col">Season</th>
          </tr>
        </thead>
        <tbody>
          {group.columns.map((column) => (
            <tr key={column.key}>
              <th scope="row">{column.label}</th>
              {averages.map((avg, i) => {
                const n = avg?.PBP_COVERAGE?.[column.key];
                return (
                  <td key={i}>
                    {formatPlayByPlay(column, avg?.[column.key], true)}
                    {Number.isInteger(n) && (
                      <small>
                        {n}/{avg.PBP_COVERAGE.TOTAL} games
                      </small>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        {has('PBP_SHOT_QUALITY') && 'Shot quality is the per-game mean of expected eFG%. '}
        {has('PBP_SELF_FG_PCT') && 'Unassisted FG% is the share of makes without an assist. '}
        {group.columns.some(({ unit }) => unit === 'ft') &&
          'Distances are per-game averages in feet. '}
        {has('PBP_AND_ONE_PCT') &&
          'And-one frequency is the share of made shots that earned an extra free throw. '}
        Counts are per game. Dashes indicate unavailable values.
      </p>
    </div>
  );
}

// `playByPlay` is the Play-by-play view, { open, category }, which the strip
// under the chart can also open; any change to it starts the sort over.
const GameLogsTable = ({
  gameLogs,
  appliedFilters,
  isLoading,
  averages = [],
  playByPlay,
  onPlayByPlayChange,
}) => {
  const { variant } = useVariant();
  const [trackingOpen, setTrackingOpen] = useState(true);
  const tracking = variant === 'B' && trackingOpen;
  const { open: showPlayByPlay, category } = playByPlay;
  const groups = groupsFor(variant)
    .map((group) => ({
      ...group,
      columns: group.columns.filter(
        ({ key }) =>
          gameLogs?.some((game) => Object.hasOwn(game, key)) &&
          averages[1]?.PBP_COVERAGE?.[key] !== 0,
      ),
    }))
    .filter((group) => group.columns.length);
  const group = groups.find((item) => item.label === category) ?? groups[0];
  const available = groups.some((item) =>
    item.columns.some(({ key }) => gameLogs.some((game) => game[key] != null)),
  );
  const advanced = available && showPlayByPlay && !tracking;
  const [sortField, setSortField] = useState('GAME_DATE');
  const [sortDirection, setSortDirection] = useState('desc');
  const [sortedFor, setSortedFor] = useState(playByPlay);
  if (sortedFor !== playByPlay) {
    setSortedFor(playByPlay);
    setSortField('GAME_DATE');
    setSortDirection('desc');
  }

  const playerAverages = React.useMemo(() => {
    if (gameLogs.length === 0) return {};

    const averages = {};
    const numericColumns = Object.keys(gameLogs[0]).filter(
      (key) => key !== 'GAME_DATE' && gameLogs.some((game) => toFiniteNumber(game[key]) !== null),
    );

    numericColumns.forEach((col) => {
      const values = gameLogs
        .map((game) => toFiniteNumber(game[col]))
        .filter((val) => val !== null);
      if (values.length > 0) {
        averages[col] = values.reduce((sum, val) => sum + val, 0) / values.length;
      }
    });

    // Calculate combination stat averages
    const praValues = gameLogs.map(
      (game) => numericOrZero(game.PTS) + numericOrZero(game.REB) + numericOrZero(game.AST),
    );
    const prValues = gameLogs.map((game) => numericOrZero(game.PTS) + numericOrZero(game.REB));
    const paValues = gameLogs.map((game) => numericOrZero(game.PTS) + numericOrZero(game.AST));
    const arValues = gameLogs.map((game) => numericOrZero(game.AST) + numericOrZero(game.REB));

    if (praValues.length > 0) {
      averages['PRA'] = praValues.reduce((sum, val) => sum + val, 0) / praValues.length;
      averages['PR'] = prValues.reduce((sum, val) => sum + val, 0) / prValues.length;
      averages['PA'] = paValues.reduce((sum, val) => sum + val, 0) / paValues.length;
      averages['AR'] = arValues.reduce((sum, val) => sum + val, 0) / arValues.length;
    }

    return averages;
  }, [gameLogs]);

  const getPerformanceColor = (value, columnId) => {
    const numericValue = toFiniteNumber(value);
    const average = toFiniteNumber(playerAverages[columnId]);
    if (numericValue === null || average === null) return 'var(--ct-dim)';
    if (average === 0) return numericValue === 0 ? 'var(--ct-text-2)' : 'var(--ct-hit)';

    let ratio = numericValue / average;

    // For turnovers and fouls, lower is better — invert the scale
    if (columnId === 'TOV' || columnId === 'PF') {
      ratio = 2 - ratio;
    }

    // Quiet 5-step ramp: neutral near average, color only at the extremes
    if (ratio >= 1.35) return 'var(--ct-x-5fce93)'; // well above average (bright hit green)
    if (ratio >= 1.12) return 'var(--ct-hit)'; // above average
    if (ratio >= 0.88) return 'var(--ct-text-2)'; // around average (neutral warm)
    if (ratio >= 0.65) return 'var(--ct-x-b3766f)'; // below average
    return 'var(--ct-x-d95f5f)'; // well below average (bright miss red)
  };

  const sortedGames = React.useMemo(() => {
    return [...gameLogs].sort((a, b) => {
      let aVal, bVal;

      // Handle combination stats
      if (sortField === 'PRA') {
        aVal = numericOrZero(a.PTS) + numericOrZero(a.REB) + numericOrZero(a.AST);
        bVal = numericOrZero(b.PTS) + numericOrZero(b.REB) + numericOrZero(b.AST);
      } else if (sortField === 'PR') {
        aVal = numericOrZero(a.PTS) + numericOrZero(a.REB);
        bVal = numericOrZero(b.PTS) + numericOrZero(b.REB);
      } else if (sortField === 'PA') {
        aVal = numericOrZero(a.PTS) + numericOrZero(a.AST);
        bVal = numericOrZero(b.PTS) + numericOrZero(b.AST);
      } else if (sortField === 'AR') {
        aVal = numericOrZero(a.AST) + numericOrZero(a.REB);
        bVal = numericOrZero(b.AST) + numericOrZero(b.REB);
      } else {
        aVal = a[sortField];
        bVal = b[sortField];
      }

      const aNumber = toFiniteNumber(aVal);
      const bNumber = toFiniteNumber(bVal);
      if (sortField.startsWith('PBP_') && (aNumber === null || bNumber === null)) {
        return Number(aNumber === null) - Number(bNumber === null);
      }
      let comparison;
      if (aNumber !== null && bNumber !== null) {
        comparison = aNumber - bNumber;
      } else {
        comparison = String(aVal ?? '').localeCompare(String(bVal ?? ''), undefined, {
          numeric: true,
        });
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [gameLogs, sortField, sortDirection]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const getSortIcon = (field) => {
    if (sortField !== field) return '↕';
    return sortDirection === 'asc' ? '↑' : '↓';
  };

  if (gameLogs.length === 0) {
    return (
      <Card className="dark-card">
        <Card.Body>
          <h4 className="mb-4">Game Logs</h4>
          {/* A request still in flight has not found nothing — it has not
              answered yet. The loading state above says so; claiming an empty
              result here would be a lie the user acts on. */}
          {!isLoading && (
            <div className="no-games-message">
              <h4>No game logs to display</h4>
            </div>
          )}
        </Card.Body>
      </Card>
    );
  }

  const standardColumns = [
    { key: 'GAME_DATE', label: 'Date', width: '60px' },
    { key: 'MATCHUP', label: 'OPP', width: '50px' },
    { key: 'WL', label: 'W/L', width: '35px' },
    { key: 'MIN', label: 'MIN', width: '40px' },
    { key: 'PTS', label: 'PTS', width: '40px' },
    { key: 'FGM', label: 'FGM', width: '40px' },
    { key: 'FGA', label: 'FGA', width: '40px' },
    { key: 'FG_PCT', label: 'FG%', width: '45px' },
    { key: 'FG3M', label: '3PM', width: '40px' },
    { key: 'FG3A', label: '3PA', width: '40px' },
    { key: 'FG3_PCT', label: '3P%', width: '45px' },
    { key: 'FTM', label: 'FTM', width: '40px' },
    { key: 'FTA', label: 'FTA', width: '40px' },
    { key: 'REB', label: 'REB', width: '40px' },
    { key: 'REB_CHANCES', label: 'REB CH', width: '54px' },
    { key: 'AST', label: 'AST', width: '40px' },
    { key: 'POTENTIAL_AST', label: 'POT AST', width: '60px' },
    ...(variant === 'A'
      ? [
          { key: 'TOUCHES', label: 'TOUCH', width: '50px' },
          { key: 'PASSES_MADE', label: 'PASS', width: '44px' },
        ]
      : []),
    { key: 'STL', label: 'STL', width: '40px' },
    { key: 'BLK', label: 'BLK', width: '40px' },
    { key: 'TOV', label: 'TOV', width: '35px' },
    { key: 'PRA', label: 'PRA', width: '45px' },
    { key: 'PR', label: 'PR', width: '40px' },
    { key: 'PA', label: 'PA', width: '40px' },
    { key: 'AR', label: 'AR', width: '40px' },
  ];

  const columns = tracking
    ? [...standardColumns.slice(0, 4), ...TRACKING_COLUMNS]
    : advanced
      ? [...standardColumns.slice(0, 4), ...group.columns]
      : standardColumns;
  return (
    <Card className="dark-card">
      <Card.Body>
        <div className="d-flex justify-content-between align-items-center mb-2">
          <h4 className="mb-0">Game Logs</h4>
          {variant === 'B' && (
            <div className="trk-views" role="group" aria-label="Game log view">
              {[
                ['Box score', !tracking && !advanced, false, false],
                ['Tracking', tracking, true, false],
                ['Play-by-play', advanced, false, true],
              ].map(([label, on, showTracking, open]) => (
                <button
                  type="button"
                  key={label}
                  className="pbp-switch"
                  aria-pressed={on}
                  onClick={() => {
                    setTrackingOpen(showTracking);
                    onPlayByPlayChange({ ...playByPlay, open });
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {available && variant !== 'B' && (
            <button
              type="button"
              aria-pressed={advanced}
              className="pbp-switch"
              onClick={() => onPlayByPlayChange({ ...playByPlay, open: !advanced })}
            >
              {isMerged(variant) ? 'Advanced' : 'Play-by-play'}
            </button>
          )}
        </div>
        <div className="mb-2">
          <AppliedFilters filters={appliedFilters || {}} />
        </div>

        {advanced && (
          <>
            <div className="pbp-categories" role="group" aria-label="Play-by-play category">
              {groups.map(({ label }) => (
                <button
                  type="button"
                  key={label}
                  className="pbp-switch"
                  aria-pressed={group.label === label}
                  onClick={() => onPlayByPlayChange({ ...playByPlay, category: label })}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="pbp-details">
              <PlayByPlaySummary averages={averages} group={group} />
              <PlayByPlayChart columns={group.columns} games={gameLogs} />
            </div>
          </>
        )}
        <div className="table-scroll-container">
          <table className="game-logs-table-compact" aria-label="Game Logs">
            <thead>
              <tr className="table-header-row">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`table-header-cell ${sortField === col.key ? 'sorted' : ''}`}
                    style={{ width: col.width, minWidth: col.width }}
                    scope="col"
                    aria-sort={
                      sortField === col.key
                        ? sortDirection === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : 'none'
                    }
                  >
                    <button
                      type="button"
                      className="table-header-button"
                      onClick={() => handleSort(col.key)}
                      aria-label={`Sort by ${col.label} (${sortField === col.key && sortDirection === 'asc' ? 'descending' : 'ascending'})`}
                    >
                      <span className="header-content">
                        <span className="header-text">{col.label}</span>
                        <span className="sort-arrow" aria-hidden="true">
                          {getSortIcon(col.key)}
                        </span>
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tracking && (
                <tr className="table-row trk-average">
                  <td className="table-cell" colSpan={3}>
                    Average
                  </td>
                  <td className="table-cell">{averages[0]?.MIN?.toFixed(0) ?? '–'}</td>
                  {TRACKING_COLUMNS.map((col) => (
                    <td key={col.key} className="table-cell">
                      {trackingText(col, averages[0], true)}
                    </td>
                  ))}
                </tr>
              )}
              {sortedGames.map((game, index) => (
                <tr key={index} className={`table-row ${index % 2 === 0 ? 'even' : 'odd'}`}>
                  {columns.map((col) => {
                    const value = game[col.key];
                    if (tracking && TRACKING_COLUMNS.includes(col))
                      return (
                        <td key={col.key} className="table-cell">
                          {trackingText(col, game)}
                        </td>
                      );
                    if (advanced && group.columns.includes(col))
                      return (
                        <td key={col.key} className="table-cell">
                          {formatPlayByPlay(col, value)}
                        </td>
                      );

                    // Calculate combination stat values for color coding
                    let displayValue = value;
                    let colorValue = value;

                    if (col.key === 'PRA') {
                      displayValue =
                        numericOrZero(game.PTS) + numericOrZero(game.REB) + numericOrZero(game.AST);
                      colorValue = displayValue;
                    } else if (col.key === 'PR') {
                      displayValue = numericOrZero(game.PTS) + numericOrZero(game.REB);
                      colorValue = displayValue;
                    } else if (col.key === 'PA') {
                      displayValue = numericOrZero(game.PTS) + numericOrZero(game.AST);
                      colorValue = displayValue;
                    } else if (col.key === 'AR') {
                      displayValue = numericOrZero(game.AST) + numericOrZero(game.REB);
                      colorValue = displayValue;
                    }

                    const numericValue = toFiniteNumber(value);

                    return (
                      <td
                        key={col.key}
                        className="table-cell"
                        style={{
                          width: col.width,
                          color: [
                            'PTS',
                            'FG_PCT',
                            'FG3_PCT',
                            'REB',
                            'AST',
                            'STL',
                            'BLK',
                            'TOV',
                            'PRA',
                            'PR',
                            'PA',
                            'AR',
                          ].includes(col.key)
                            ? getPerformanceColor(colorValue, col.key)
                            : 'var(--ct-x-cccccc)',
                        }}
                      >
                        {col.key === 'GAME_DATE'
                          ? formatGameLogDate(value)
                          : col.key === 'MATCHUP'
                            ? typeof value === 'string'
                              ? value.split(' ')[2] || 'N/A'
                              : 'N/A'
                            : col.key === 'WL'
                              ? value || '-'
                              : col.key === 'MIN'
                                ? numericValue === null
                                  ? 'N/A'
                                  : Math.floor(numericValue)
                                : col.key === 'FG_PCT' || col.key === 'FG3_PCT'
                                  ? numericValue === null
                                    ? 'N/A'
                                    : `${(numericValue * 100).toFixed(0)}%`
                                  : ['PRA', 'PR', 'PA', 'AR'].includes(col.key)
                                    ? displayValue
                                    : numericValue === null
                                      ? col.key === 'REB_CHANCES' || col.key === 'POTENTIAL_AST'
                                        ? '–'
                                        : 'N/A'
                                      : numericValue}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card.Body>
    </Card>
  );
};

export default GameLogsTable;
