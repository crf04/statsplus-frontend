import { filterSetToSearchParams, withLineType } from '../filterUtils';

// Game-log Line Types are market keys except 3PM, which they spell FG3M.
const LINE_TYPE_FOR_STAT = { '3PM': 'FG3M' };

// Game Logs name the season the Matchup read, since their own default may differ,
// and open on the stat shown.
export const gameLogsPath = (playerName, stat, season) =>
  `/?${withLineType(
    filterSetToSearchParams({ player_name: playerName, season_filter: season ?? undefined }),
    LINE_TYPE_FOR_STAT[stat] ?? stat,
  )}`;
