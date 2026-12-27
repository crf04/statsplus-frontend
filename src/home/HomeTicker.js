import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatTip } from '../calendarDate';
import TeamBadge from '../matchups/TeamBadge';
import { dayName, lastName, matchupsPath, shortSlateDay } from './homeFormat';

/*
 * The scoreboard under the header: every game today, in tip-off order
 * (crf04/statsplus#565). Each cell is the tip-off time, then `AWAY @ HOME`,
 * each team heading its own column: its mark, a badge counting its players
 * with a posted line (none when unknown), and its Out, Doubtful and
 * Questionable regulars. A team whose report is stored with nobody on it
 * reads "No one out"; one with no report yet shows nothing. Each cell opens
 * the game's Matchup. A team lists its first MAX_ROWS players, who average the
 * most minutes (the Slate's order), and a button under the cell shows the rest.
 */
const MAX_ROWS = 4;

const MARKS = {
  Out: { mark: 'O', tone: 'is-out' },
  Doubtful: { mark: 'D', tone: 'is-doubtful' },
  Questionable: { mark: 'Q', tone: 'is-questionable' },
};

// What one column shows, and says aloud, for a decoded team. `rows` is null
// when no injury report is stored.
const teamColumn = (team) => ({
  tricode: team.tricode,
  count: team.postedPlayerCount ?? null,
  rows:
    team.injured == null
      ? null
      : team.injured.map((player) => ({
          key: player.playerId ?? player.name,
          name: lastName(player.name),
          status: player.status,
          ...MARKS[player.status],
        })),
});

const spokenColumn = ({ tricode, count, rows }) =>
  [
    count === null ? tricode : `${tricode} ${count} with lines`,
    ...(rows?.length === 0 ? ['no one out'] : []),
    ...(rows ?? []).map((row) => `${row.name} ${row.status}`),
  ].join(', ');

const hiddenCount = ({ rows }) => Math.max((rows?.length ?? 0) - MAX_ROWS, 0);

const TeamColumn = ({ column, expanded }) => (
  <div className="home-tick-team">
    <div className="home-tick-head">
      <TeamBadge tricode={column.tricode} size="md" className="home-tick-badge" />
      {column.count !== null && (
        <span className="home-tick-count" title="Players with a posted line">
          {column.count}
        </span>
      )}
    </div>
    {column.rows?.length === 0 && <p className="home-tick-none">No one out</p>}
    {column.rows?.length > 0 && (
      <ul className="home-tick-injured">
        {(expanded ? column.rows : column.rows.slice(0, MAX_ROWS)).map((row) => (
          <li key={row.key}>
            <span className={`home-tick-mark ${row.tone}`} title={row.status}>
              {row.mark}
            </span>
            <span className="home-tick-name">{row.name}</span>
          </li>
        ))}
      </ul>
    )}
  </div>
);

// The button is the link's sibling, since a link cannot hold one; the grid they
// share keeps each "+N" under its own team.
const GameCell = ({ game }) => {
  const [expanded, setExpanded] = useState(false);
  const away = teamColumn(game.away);
  const home = teamColumn(game.home);
  const more = [hiddenCount(away), hiddenCount(home)];
  return (
    <div className="home-tick-cell">
      <Link
        to={`/matchups/${game.gameId}`}
        className="home-tick"
        aria-label={`${away.tricode} at ${home.tricode} Matchup, ${formatTip(
          game.scheduledAt,
        )}. ${spokenColumn(away)}. ${spokenColumn(home)}.`}
      >
        <span className="home-tick-time">{formatTip(game.scheduledAt)}</span>
        <TeamColumn column={away} expanded={expanded} />
        <span className="home-tick-at">@</span>
        <TeamColumn column={home} expanded={expanded} />
      </Link>
      {more.some(Boolean) && (
        <button
          type="button"
          className="home-tick-more"
          aria-expanded={expanded}
          aria-label={`All injured players, ${away.tricode} at ${home.tricode}`}
          onClick={() => setExpanded(!expanded)}
        >
          {more.map((count, side) => (
            <span key={side === 0 ? 'away' : 'home'}>
              {count > 0 && (expanded ? 'Less ▴' : `+${count} ▾`)}
            </span>
          ))}
        </button>
      )}
    </div>
  );
};

const HomeTicker = ({ slateDate, games, fallback = null }) => (
  <nav
    className="home-ticker"
    aria-label={fallback ? `${dayName(fallback)}'s games` : "Today's games"}
  >
    <Link to={matchupsPath(fallback, slateDate)} className="home-ticker-label">
      {fallback && `${dayName(fallback)} · `}
      {shortSlateDay(slateDate)} <b>{games.length === 1 ? '1 game' : `${games.length} games`}</b>
    </Link>
    <div className="home-ticker-track">
      {games.map((game) => (
        <GameCell key={game.gameId} game={game} />
      ))}
    </div>
  </nav>
);

export default HomeTicker;
