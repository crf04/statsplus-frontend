// What the slate preview reads from a game's matchup payload: the Defense
// Sheet's funnel rows at a chosen σ, and the players with a posted Points line.
import { bookName, sliceName } from '../displayConfig';
import { formatPrice } from '../linePrices';
import { withSeason } from '../../EvidenceSeason';
import { team as teamInfo } from '../teams';
import { quoteFor } from '../quote';
import { ordinal } from '../../numberUtils';

export const gamePath = (game, linked, search = '') =>
  withSeason(`/matchups/${game.gameId}${search}`, linked);

export const teamColor = (tricode) => teamInfo(tricode)?.color ?? 'var(--ct-line-strong)';

// "Portland Trail Blazers" → "Trail Blazers"; otherwise the last word.
export const nickname = (name) =>
  /Trail Blazers$/.test(name) ? 'Trail Blazers' : name.split(' ').at(-1);

/* ------------------------------ funnels ------------------------------ */

// The bases and row filters are shared with the Matchup page's DefenseSheet.
export const SHEET_BASES = [
  'playTypes',
  'shotTypes',
  'shotZones',
  'assistLocations',
  'traditional',
  'reboundTypes',
];
const WINDOW = 'season';
export const rowMeasure = (row) => (row.key.includes(':') ? row.key.split(':')[1] : null);
// Turnovers are forced, not allowed, so they are no funnel.
const isForced = (row) => rowMeasure(row) === 'TOV' || row.key === 'OPP_TOV';
// Assists by location are left off the funnels; the game page's sheet still shows them.
const FUNNEL_BASES = SHEET_BASES.filter((base) => base !== 'assistLocations');
// Catch-and-shoot 2s and under-10-ft 3s are too rare to read.
export const isRareShotType = (row) => /^(Catch and Shoot:FG2|Less Than 10 ft:FG3)/.test(row.key);

const measureWord = (base, row) => {
  const measure = rowMeasure(row);
  if (base === 'playTypes') return { PTS: 'pts' }[measure];
  if (base === 'shotTypes' || base === 'shotZones') return /M$/.test(measure) ? 'makes' : 'att';
  return null;
};

const lineName = (base, row) => {
  const shotValue = base === 'shotTypes' ? /^FG([23])/.exec(rowMeasure(row) || '')?.[1] : null;
  const name = sliceName(row.sliceKey);
  return {
    id: shotValue ? `${row.sliceKey} ${shotValue}s` : row.sliceKey,
    name: shotValue ? `${name} ${shotValue}s` : name,
  };
};

const sheetRows = (team) =>
  FUNNEL_BASES.filter((base) => team.defenseSheet[base]).flatMap((base) =>
    team.defenseSheet[base]
      .filter(
        (row) =>
          !(base === 'playTypes' && rowMeasure(row) === 'POSS') &&
          !(base === 'shotTypes' && isRareShotType(row)) &&
          !isForced(row) &&
          row[WINDOW] !== null &&
          row[WINDOW].percentVsLeagueAverage !== null,
      )
      .map((row) => ({
        ...lineName(base, row),
        key: `${base}:${row.key}`,
        measure: measureWord(base, row),
        percent: row[WINDOW].percentVsLeagueAverage,
        sigma: row[WINDOW].sigmaDeviation,
        rank: row[WINDOW].rank,
      })),
  );

/*
 * A defense's funnels at `level`σ: the rows at least that many σ above league
 * (`more`) and below it (`less`). Each side has one row per sheet line (its
 * largest), largest % vs league first.
 */
export const funnelRows = (team, level) => {
  const rows = sheetRows(team);
  const side = (sign) => {
    const best = new Map();
    for (const row of rows)
      if (
        row.sigma * sign >= level &&
        row.percent * sign > 0 &&
        (!best.has(row.id) || best.get(row.id).percent * sign < row.percent * sign)
      )
        best.set(row.id, row);
    return [...best.values()].sort((a, b) => (b.percent - a.percent) * sign);
  };
  return { more: side(1), less: side(-1) };
};

export const rowLabel = (row) => `${row.name}${row.measure ? ` ${row.measure}` : ''}`;

export const rankWords = (rank) =>
  rank === 30
    ? 'allows the most'
    : rank === 1
      ? 'allows the fewest'
      : rank >= 16
        ? `allows the ${ordinal(31 - rank)} most`
        : `allows the ${ordinal(rank)} fewest`;

// The Defense Sheet's rank dot on its red→green track: 1 fewest, 30 most.
export function RankTrack({ rank }) {
  return (
    <span className="ms-track" role="img" aria-label={`Rank ${rank} of 30: ${rankWords(rank)}`}>
      <i style={{ left: `${((rank - 1) / 29) * 100}%`, '--rank': rank }}>{rank}</i>
    </span>
  );
}

/* --------------------------- posted lines --------------------------- */

/*
 * Every player posted in PTS and not ruled Out, highest line first. The line
 * and its one source's Over and Under are the ones the game page shows for
 * that player (quoteFor), so the slate and the page never disagree.
 */
const STAT = 'PTS';

const ruledOut = (response) =>
  new Set(
    (response.injuries?.teams ?? [])
      .flatMap((team) => team.entries ?? [])
      .filter((entry) => entry.canonical_status === 'Out')
      .map((entry) => entry.canonical_player_id),
  );

export const postedLines = (matchup) => {
  const out = ruledOut(matchup.response);
  return matchup.players
    .filter((player) => !out.has(player.id))
    .map((player) => ({ player, quote: quoteFor(player, STAT) }))
    .filter(({ quote }) => quote !== null)
    .sort((a, b) => b.quote.line - a.quote.line)
    .map(({ player, quote }) => ({
      id: player.id,
      name: player.name,
      tricode: player.tricode,
      line: quote.line,
      over: quote.over,
      under: quote.under,
      source: quote.over !== null && quote.under !== null ? bookName(quote.source) : null,
    }));
};

export const price = (value) => (value === null ? '—' : formatPrice(value));
