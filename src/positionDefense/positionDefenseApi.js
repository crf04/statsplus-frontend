import { apiClient, getApiUrl } from '../config';
import { isRecord, strictDecoders } from '../decoding';

/*
 * Defense by position (crf04/statsplus#638): how each team's opponents at a
 * Position produced against it, compared with those players' own per-minute
 * averages in their other games. One read per split covers every stat, so a
 * page reads each split once per season and picks stats from the answer.
 */
export const SPLITS = {
  group: ['Guard', 'Wing', 'Big'],
  depth: ['PG', 'SG', 'SF', 'PF', 'C'],
};
const ALL = 'All';
const SEASON = /^\d{4}-\d{2}$/;

const invalid = () => new Error('The position defense endpoint returned an invalid response.');
const { requireString, requireNumberOrNull } = strictDecoders(invalid);
const requireCount = (value) => {
  if (!Number.isInteger(value) || value < 0) throw invalid();
  return value;
};
const requireRankOrNull = (value) => {
  if (value === null) return null;
  if (!Number.isInteger(value) || value < 1 || value > 30) throw invalid();
  return value;
};

const decodeTeam = (team) => {
  if (!isRecord(team)) throw invalid();
  const vsExpected = requireNumberOrNull(team.vs_expected);
  const rank = requireRankOrNull(team.rank);
  if ((vsExpected === null) !== (rank === null)) throw invalid();
  return {
    tricode: requireString(team.tricode),
    games: requireCount(team.games),
    allowedPerGame: requireNumberOrNull(team.allowed_per_game),
    vsExpected,
    rank,
  };
};

// `players` came after the rest of the read (crf04/statsplus-backend#985), so
// a backend without it outlines nobody.
const decodePlayers = (value, positions) => {
  if (value === undefined) return {};
  if (!isRecord(value)) throw invalid();
  for (const position of Object.values(value)) {
    if (!positions.includes(position)) throw invalid();
  }
  return { ...value };
};

/*
 * Null when the answer is unavailable: the page then shows no block for this
 * split rather than an error. Otherwise `figures[position][stat][tricode]`,
 * and each Position's league average allowed per game, which marks a stat too
 * small to read.
 */
export const decodePositionDefense = (data, split) => {
  const positions = SPLITS[split];
  if (!isRecord(data) || data.split !== split) throw invalid();
  if (data.status === 'unavailable') return null;
  if (data.status !== 'ok' || typeof data.season !== 'string' || !SEASON.test(data.season)) {
    throw invalid();
  }
  if (!Array.isArray(data.rows)) throw invalid();
  const known = [...positions, ALL];
  const figures = {};
  const leagueAverage = {};
  for (const row of data.rows) {
    if (!isRecord(row) || !known.includes(row.position) || !Array.isArray(row.teams)) {
      throw invalid();
    }
    const stat = requireString(row.stat);
    figures[row.position] ??= {};
    leagueAverage[row.position] ??= {};
    if (figures[row.position][stat]) throw invalid();
    const teams = {};
    for (const team of row.teams.map(decodeTeam)) {
      if (teams[team.tricode]) throw invalid();
      teams[team.tricode] = team;
    }
    const allowed = Object.values(teams)
      .map((team) => team.allowedPerGame)
      .filter((value) => value !== null);
    figures[row.position][stat] = teams;
    leagueAverage[row.position][stat] = allowed.length
      ? allowed.reduce((sum, value) => sum + value, 0) / allowed.length
      : null;
  }
  return {
    split,
    season: data.season,
    asOf: data.as_of === null ? null : requireString(data.as_of),
    positions,
    figures,
    leagueAverage,
    players: decodePlayers(data.players, positions),
  };
};

// The Matchup page and game logs spell three stats differently from this read.
const STAT_OF_MARKET = { FG3A: '3PA', FG3M: '3PM', STKS: 'SB' };
export const statOfMarket = (market) => STAT_OF_MARKET[market] ?? market;

const NAMES = { Guard: 'Guards', Wing: 'Wings', Big: 'Bigs' };
export const positionName = (position) => NAMES[position] ?? position;

// Below this many a game across the league, a Position's figure is too small to read.
const THIN = 2;

/*
 * One split's figures against `team` for a page market, in Position order, or
 * null when the read has no rows for that stat. `mine` is the player's own
 * label in this split.
 */
export const figuresFor = (table, team, market, playerId) => {
  const stat = statOfMarket(market);
  if (!table || !table.figures[ALL]?.[stat]) return null;
  const mine = playerId == null ? null : (table.players[String(playerId)] ?? null);
  const figures = table.positions
    .map((position) => {
      const figure = table.figures[position]?.[stat]?.[team];
      if (!figure) return null;
      const average = table.leagueAverage[position][stat];
      return {
        ...figure,
        position,
        stat: market,
        average,
        thin: average !== null && average < THIN,
        mine: position === mine,
      };
    })
    .filter(Boolean);
  return figures.length ? figures : null;
};

export const fetchPositionDefense = async (split, { season, signal } = {}) => {
  const { data } = await apiClient.get(getApiUrl('POSITION_DEFENSE'), {
    params: { split, ...(season ? { season } : {}) },
    signal,
  });
  return decodePositionDefense(data, split);
};

/*
 * Every stat comes in one answer per split and season, so the page keeps it:
 * changing stat, player or defense reuses it. A failed read is forgotten so
 * the next visit asks again; its block stays hidden meanwhile.
 */
const cache = new Map();
export const loadPositionDefense = (split, season) => {
  const key = `${split}|${season ?? ''}`;
  if (!cache.has(key)) {
    const request = fetchPositionDefense(split, { season }).catch(() => {
      cache.delete(key);
      return null;
    });
    cache.set(key, request);
  }
  return cache.get(key);
};
export const clearPositionDefenseCache = () => cache.clear();
