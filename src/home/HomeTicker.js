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
 * the game's Matchup.
 */
const MARKS = {
  Out: { mark: 'OUT', tone: 'is-out' },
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

const TeamColumn = ({ column }) => (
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
        {column.rows.map((row) => (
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
      {games.map((game) => {
        const away = teamColumn(game.away);
        const home = teamColumn(game.home);
        return (
          <Link
            key={game.gameId}
            to={`/matchups/${game.gameId}`}
            className="home-tick"
            aria-label={`${away.tricode} at ${home.tricode} Matchup, ${formatTip(
              game.scheduledAt,
            )}. ${spokenColumn(away)}. ${spokenColumn(home)}.`}
          >
            <span className="home-tick-time">{formatTip(game.scheduledAt)}</span>
            <div className="home-tick-teams">
              <TeamColumn column={away} />
              <span className="home-tick-at">@</span>
              <TeamColumn column={home} />
            </div>
          </Link>
        );
      })}
    </div>
  </nav>
);

export default HomeTicker;
