// What the slate preview reads from a game's matchup payload: the Defense
// Sheet's funnel rows at a chosen σ, and the players with a posted Points line.
import { bookName, sliceName } from '../displayConfig';
import { formatPrice } from '../linePrices';
import { withSeason } from '../../EvidenceSeason';
import { team as teamInfo } from '../teams';

export const gamePath = (game, linked, search = '') =>
  withSeason(`/matchups/${game.gameId}${search}`, linked);

export const teamColor = (tricode) => teamInfo(tricode)?.color ?? 'var(--ct-line-strong)';

// "Portland Trail Blazers" → "Trail Blazers"; otherwise the last word.
export const nickname = (name) =>
  /Trail Blazers$/.test(name) ? 'Trail Blazers' : name.split(' ').at(-1);

export const ordinal = (n) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
};

/* ------------------------------ funnels ------------------------------ */

// The sheet's own bases, row filters and window (MatchupDetailPage DefenseSheet).
const SHEET_BASES = [
  'playTypes',
  'shotTypes',
  'shotZones',
  'assistLocations',
  'traditional',
  'reboundTypes',
];
const WINDOW = 'season';
const rowMeasure = (row) => (row.key.includes(':') ? row.key.split(':')[1] : null);
// Turnovers are forced, not allowed, so they are no funnel.
const isForced = (row) => rowMeasure(row) === 'TOV' || row.key === 'OPP_TOV';
const isRareShotType = (row) => /^(Catch and Shoot:FG2|Less Than 10 ft:FG3)/.test(row.key);

const measureWord = (base, row) => {
  const measure = rowMeasure(row);
  if (base === 'playTypes') return { PTS: 'pts', FTT: 'FT trips' }[measure];
  if (base === 'shotTypes' || base === 'shotZones') return /M$/.test(measure) ? 'makes' : 'att';
  if (base === 'assistLocations') return 'assists';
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
  SHEET_BASES.filter((base) => team.defenseSheet[base]).flatMap((base) =>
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
 * A defense's funnels at `level`σ: rows above league by at least that many σ,
 * one per sheet line (its largest), largest % vs league first.
 */
export const funnelRows = (team, level) => {
  const best = new Map();
  for (const row of sheetRows(team))
    if (
      row.sigma >= level &&
      row.percent > 0 &&
      (!best.has(row.id) || best.get(row.id).percent < row.percent)
    )
      best.set(row.id, row);
  return [...best.values()].sort((a, b) => b.percent - a.percent);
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
 * Every player posted in PTS and not ruled Out, highest line first.
 * The line is the one most sources post; its prices are one source's own Over
 * and Under at that line: the first sportsbook alphabetically that prices both
 * sides, else the first DFS or prediction-market provider that does.
 */
const STAT = 'PTS';

// Prediction markets price the line from what traders pay, so the line count
// leads with them; listed in the order they win a tie.
const MARKET_PROVIDERS = ['polymarket', 'novig', 'kalshi'];
// Providers whose price sits on one pick, in the order they win a tie after
// the sportsbooks.
const PRICED_PROVIDERS = ['underdog', 'novig', 'polymarket', 'kalshi', 'dabble'];

const providerRank = (provider) => {
  const market = MARKET_PROVIDERS.indexOf(provider);
  if (market !== -1) return market;
  return provider === 'prizepicks' ? MARKET_PROVIDERS.length : MARKET_PROVIDERS.length + 1;
};

const headlineFor = (player) => {
  const providers = Object.keys(player.provenance)
    .filter((provider) => player.provenance[provider].includes(STAT))
    .sort((a, b) => providerRank(a) - providerRank(b))
    .map((provider) => player.lines[provider]?.[STAT] ?? null);
  const books = (player.bookLines?.[STAT]?.books ?? []).map((entry) => entry.line);
  const lines = [...providers, ...books].filter((line) => line !== null);
  const count = (line) => lines.filter((other) => other === line).length;
  return lines.reduce(
    (lead, line) => (lead === null || count(line) > count(lead) ? line : lead),
    null,
  );
};

const bothSides = (source) =>
  source && source.over !== null && source.under !== null ? source : null;

const sourceAt = (player, line) => {
  const book = [...(player.bookLines?.[STAT]?.books ?? [])]
    .filter((entry) => !entry.stale && entry.line === line)
    .sort((a, b) => (a.book < b.book ? -1 : 1))
    .map((entry) => ({ provider: entry.book, over: entry.over, under: entry.under }))
    .find(bothSides);
  if (book) return book;
  return PRICED_PROVIDERS.map((provider) => {
    const quote = player.linePrices?.[provider]?.[STAT];
    return quote && player.lines?.[provider]?.[STAT] === line
      ? { provider, over: quote.over, under: quote.under }
      : null;
  }).find(bothSides);
};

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
    .map((player) => ({ player, line: headlineFor(player) }))
    .filter(({ line }) => line !== null)
    .sort((a, b) => b.line - a.line)
    .map(({ player, line }) => {
      const source = sourceAt(player, line);
      return {
        id: player.id,
        name: player.name,
        tricode: player.tricode,
        line,
        over: source?.over ?? null,
        under: source?.under ?? null,
        source: source ? bookName(source.provider) : null,
      };
    });
};

export const price = (value) => (value === null ? '—' : formatPrice(value));
