import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { fetchGameLogsData, getRequestErrorMessage } from '../gameLogsApi';
import ErrorMessage from '../feedback/ErrorMessage';
import { gameLogsPath } from './gameLogsPath';

const GAMES = 20;
// Game-log columns are market keys except 3PM, which they spell FG3M, and the
// combos, which no row carries: they are the sum of their parts.
const COLUMNS_FOR_STAT = {
  '3PM': ['FG3M'],
  PRA: ['PTS', 'REB', 'AST'],
  PR: ['PTS', 'REB'],
  PA: ['PTS', 'AST'],
  RA: ['REB', 'AST'],
  STKS: ['STL', 'BLK'],
};
const valueOf = (row, stat) => {
  const values = (COLUMNS_FOR_STAT[stat] ?? [stat]).map((column) => row[column]);
  return values.every(Number.isFinite) ? values.reduce((sum, value) => sum + value, 0) : null;
};

// One request per player covers every market, so a market switch reuses it.
const cache = new Map();
const loadLogs = (name, season) => {
  const key = `${name}|${season ?? ''}`;
  if (!cache.has(key)) {
    const request = fetchGameLogsData({
      player_name: name,
      ...(season ? { season_filter: season } : {}),
    }).catch((error) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, request);
  }
  return cache.get(key);
};

const formatValue = (value) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
// "HOU vs. NYK" → "NYK", "HOU @ NYK" → "@NYK".
const opponentOf = (matchup = '') => {
  const away = matchup.includes('@');
  const tricode = matchup.split(/\s+/).at(-1);
  return away ? `@${tricode}` : tricode;
};
const shortDate = (iso) => {
  const [, month, day] = iso.split('-');
  return `${Number(month)}/${Number(day)}`;
};

/*
 * His last 20 games in one market, oldest left, one bar each against tonight's
 * line: green over it, red under, grey on it. No line leaves the bars neutral.
 */
export default function GameLogBars({ playerName, season, stat, line }) {
  const [state, setState] = useState({ status: 'loading', key: null, logs: [], error: null });
  const scroller = useRef(null);
  const key = `${playerName}|${season ?? ''}`;
  useEffect(() => {
    let live = true;
    setState((current) =>
      current.key === key ? current : { status: 'loading', key, logs: [], error: null },
    );
    loadLogs(playerName, season)
      .then((data) => live && setState({ status: 'ready', key, logs: data.gameLogs, error: null }))
      .catch(
        (error) =>
          live &&
          setState({ status: 'error', key, logs: [], error: getRequestErrorMessage(error) }),
      );
    return () => {
      live = false;
    };
  }, [key, playerName, season]);

  const games = state.logs
    .filter((row) => valueOf(row, stat) !== null)
    .slice(-GAMES)
    .map((row) => ({
      value: valueOf(row, stat),
      date: row.GAME_DATE,
      opponent: opponentOf(row.MATCHUP),
      minutes: row.MIN,
    }));

  // On a phone the newest games are the ones in view.
  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, [games.length, stat]);

  if (state.status === 'loading') return <p className="game-log-note">Loading game logs…</p>;
  if (state.status === 'error')
    return (
      <p className="game-log-note">
        <ErrorMessage message={state.error} />
      </p>
    );
  if (games.length === 0) return <p className="game-log-note">No {stat} game logs this season.</p>;

  const top = Math.max(...games.map((game) => game.value), line ?? 0, 1) * 1.12;
  const height = (value) => `${(value / top) * 100}%`;
  const tone = (value) =>
    line === null
      ? 'bar-flat'
      : value > line
        ? 'bar-over'
        : value < line
          ? 'bar-under'
          : 'bar-flat';
  const overs = line === null ? null : games.filter((game) => game.value > line).length;
  return (
    <section className="game-log-bars" aria-label={`Last ${games.length} games, ${stat}`}>
      <div className="bars-head">
        <h3>
          Last {games.length} · {stat}
          {overs !== null && (
            <span>
              {overs}/{games.length} over {formatValue(line)}
            </span>
          )}
        </h3>
        <Link className="player-game-logs" to={gameLogsPath(playerName, stat, season)}>
          Game logs
          <ArrowUpRight size={12} strokeWidth={2.4} aria-hidden="true" />
        </Link>
      </div>
      <div className="bars-scroll" ref={scroller}>
        <div className="bars-chart" style={{ '--bar-games': games.length }}>
          <div className="bars-plot">
            {games.map((game) => (
              <div
                className="bars-col"
                key={game.date}
                title={`${game.date} ${game.opponent} · ${formatValue(game.value)} ${stat} · ${Math.round(game.minutes)} min`}
              >
                <span className={`bar ${tone(game.value)}`} style={{ height: height(game.value) }}>
                  <b>{formatValue(game.value)}</b>
                </span>
              </div>
            ))}
            {line !== null && (
              <span className="bars-line" style={{ bottom: height(line) }} aria-hidden="true">
                <i>{formatValue(line)}</i>
              </span>
            )}
          </div>
          <div className="bars-axis" aria-hidden="true">
            {games.map((game) => (
              <span key={game.date}>
                <b>{game.opponent}</b>
                {shortDate(game.date)}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
