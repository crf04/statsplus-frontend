import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Bookmark, ChevronDown } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import LoginButton from '../components/Auth/LoginButton';
import { getRequestErrorMessage, isRequestCancelled } from '../gameLogsApi';
import { formatAge, useMinuteNow } from '../freshness';
import { filterSetToSearchParams, withLineType } from '../filterUtils';
import { getStatusPresentation, getSurfaceFreshnessPresentation } from '../slateStatus';
import {
  DIET_BASE_WIRE_NAMES,
  ROTATION_SOURCE,
  fetchMatchup,
  fetchMatchupSelection,
} from './matchupApi';
import {
  MARKET_PROVIDERS,
  UNAVAILABLE_RELATIVE_LABEL,
  bookMark,
  bookName,
  categoryLabel,
  findDietShare,
  formatScorePercent,
  dietBaseVolumePerGame,
  getDisplayableDietShare,
  isThinDietShare,
  orderCategories,
  sliceName,
} from './displayConfig';
import { SEASON_WINDOW_REASONS, WINDOW_REASONS } from '../windowReasons';
import { isSeasonRefusal, trailingSample, trailingSeason } from '../servingSeason';
import { getTodaySlateDate } from '../calendarDate';
import { EvidenceSeasonBar, SeasonRefusal, useEvidenceSeason, withSeason } from '../EvidenceSeason';
import { seasonOfGameId } from '../gameSeason';
import { bestPrices, formatPrice } from './linePrices';
import SelectionCard from './SelectionCard';
import TargetCaptureModal from '../targets/TargetCaptureModal';
import '../readings.css';
import './MatchupDetailPage.css';
import ErrorMessage from '../feedback/ErrorMessage';
import HelpTip from '../help/HelpTip';
// PROTOTYPE (throwaway, branch prototype/matchup-total-view)
import { isPrototypeActive, PrototypeSwitcher, useVariant } from './totalViewPrototype/mode';
import TotalView from './totalViewPrototype/variants';

const WINDOWS = [
  { key: 'season', label: 'Season' },
  { key: 'last15', label: 'Last 15' },
];
const DEVIATIONS = [
  { value: 0, label: 'All deviations' },
  { value: 1, label: 'At least 1 sigma' },
  { value: 2, label: 'At least 2 sigma' },
];
const SECTION_REASONS = {
  no_point_in_time_snapshot: 'No point-in-time snapshot was captured for this game.',
  no_pregame_snapshot: 'No pregame injury snapshot was archived for this game.',
  game_logs_incomplete: 'Canonical game logs are incomplete for this game.',
  no_game_log_rows: 'No canonical game-log rows exist for this game.',
  player_pool_unavailable: 'No Player Pool snapshot is available for this game.',
};
const surfaceReason = (unavailableReason, windowKey = 'last15') =>
  (windowKey === 'season' ? SEASON_WINDOW_REASONS : WINDOW_REASONS)[unavailableReason] ||
  SECTION_REASONS[unavailableReason] ||
  `${unavailableReason}.`;
const sectionReason = (section) => surfaceReason(section.unavailableReason);
const WINDOW_SECTIONS = { season: 'seasonDefense', last15: 'last15Defense' };

// Before a team has played 15 games, Last 15 covers the games so far and is
// named by their count. A section's own count wins over its window's, and a
// null count is a full window.
const last15Games = (state, section) =>
  (state?.windowGames === undefined ? section?.windowGames : state.windowGames) ?? 15;
const shortestLast15 = (matchup) =>
  Math.min(
    ...Object.values(matchup.league.surfaceAvailability).map((windows) =>
      last15Games(windows.last15, matchup.experience.sections?.last15Defense),
    ),
  );

// "a", "a and b", "a, b and c".
const listWords = (words, conjunction = 'and') =>
  words.length < 2
    ? words.join('')
    : `${words.slice(0, -1).join(', ')} ${conjunction} ${words.at(-1)}`;
// Whole numbers stay whole; a half-point line keeps its half.
const formatStat = (value) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
const toneClass = (value) =>
  value === null || value === 0 ? 'tone-flat' : value > 0 ? 'tone-up' : 'tone-down';

/* ------------------------------- Summary ------------------------------- */

// The game's date and tip-off read in the reader's own zone, as the
// selection card does.
const gameDay = (game) =>
  new Date(game.scheduledAt).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
const clock = (iso) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const gameStatus = (game) =>
  game.status === 'final'
    ? 'Final'
    : game.status === 'postponed'
      ? 'Postponed'
      : `Tip-off ${clock(game.scheduledAt)}`;

// A book with lines in the pool; a missing or unavailable one has none.
const hasLines = (surface) => !['missing', 'unavailable'].includes(surface.status);

// The books the live sheet's lines come from. The pool names the books it
// read; an older pool names none, so the players' provenance stands in.
const linesBooks = (matchup) => {
  const { pool } = matchup.freshness;
  if (!hasLines(pool)) return [];
  if (pool.providers.length) {
    return pool.providers.filter(hasLines).map((provider) => provider.name);
  }
  return [...new Set(matchup.players.flatMap((player) => Object.keys(player.provenance)))];
};

// The live header warns only when the lines themselves are old: the oldest
// read among the books it names, once it crosses the pool's freshness bar.
const staleLinesWarning = (matchup, now) => {
  const { pool } = matchup.freshness;
  const surfaces = pool.providers.length ? pool.providers.filter(hasLines) : [pool];
  const stale = surfaces.filter(
    (surface) =>
      surface.retrievedAt && getSurfaceFreshnessPresentation(surface, 'pool', now).warning,
  );
  if (!stale.length) return null;
  const oldest = stale.reduce((a, b) =>
    new Date(a.retrievedAt) <= new Date(b.retrievedAt) ? a : b,
  );
  return `Lines last read ${formatAge(oldest.retrievedAt, now)}.`;
};

/*
 * One sentence in place of the provenance block: when the game is and what
 * the sheet is built on. A finished game also says what it does not have; a
 * live one adds a warning only when its lines are stale.
 */
function MatchupSummary({ matchup, now }) {
  const { game, experience } = matchup;
  if (experience.mode === 'historical') {
    const missing = [];
    if (experience.sections.last15Defense.status !== 'available') missing.push('Last 15');
    if (experience.sections.injuries.status !== 'available') missing.push('injury report');
    return (
      <section className="matchup-summary" aria-label="Matchup summary">
        <p>
          {gameDay(game)} · {gameStatus(game)}.{' '}
          <span>
            Full-season defense ranks
            {missing.length ? `; no ${listWords(missing, 'or')}.` : '.'}
          </span>
        </p>
      </section>
    );
  }
  const books = linesBooks(matchup);
  const warning = books.length ? staleLinesWarning(matchup, now) : null;
  return (
    <section className="matchup-summary" aria-label="Matchup summary">
      <p>
        {gameDay(game)} · {gameStatus(game)}.{' '}
        <span>
          {books.length ? `Lines from ${listWords(books.map(bookName))}.` : 'No lines posted yet.'}
        </span>
        {matchup.freshness.pool.status === 'closing' && (
          <> {getStatusPresentation('closing').currentPoolMessage}</>
        )}
        {warning && (
          <>
            {' '}
            <span className="matchup-warning">{warning}</span>
          </>
        )}
      </p>
    </section>
  );
}

/* --------------------------------- Rail -------------------------------- */

// A player belongs under every market he holds a line in or has a Matchup
// Score for: the Matchup scores markets CourtAI has no line for (statsplus#457).
const listsUnder = (player, market) =>
  market === 'All' ||
  player.statCategories.includes(market) ||
  Object.hasOwn(player.scores, market);

// A score is unavailable, not zero, when the contract could not compute it.
// A Blend withheld alongside named missing inputs is an incomplete score, so
// no single component may stand in for it. A defensive category from a backend
// that predates its Blend names nothing missing, so its component is the whole
// score.
// The cell keeps its `thin` flag, which the rail shows as a dotted underline.
const scoreFor = (player, stat, windowKey) => {
  const score = player.scores[stat]?.[windowKey];
  if (!score) return null;
  if (score.blend === null && score.missingInputs.length > 0) return null;
  return score.blend ?? Object.values(score.components)[0] ?? null;
};

// His season average in the stat. A backend that does not serve
// `season_averages` still has his points, as `season_scoring`.
const seasonAverageFor = (player, stat) => {
  if (!player.seasonAverages) return stat === 'PTS' ? player.seasonScoring : null;
  return Object.hasOwn(player.seasonAverages, stat) ? player.seasonAverages[stat] : null;
};

const postedLine = (player, provider, stat) => {
  const markets = Object.hasOwn(player.lines, provider) ? player.lines[provider] : {};
  return Object.hasOwn(markets, stat) ? markets[stat] : null;
};

/*
 * The line the row leads with: the one most sources post, counting every DFS
 * and prediction-market provider and every sportsbook that posts him in this
 * stat. A tie goes to the first source in order: Polymarket, Novig, Kalshi,
 * PrizePicks, the other providers, then the sportsbooks. A lone far rung on a
 * prediction market's ladder therefore never outvotes the books
 * (statsplus#338). No line anywhere is a null headline, never a guess.
 */
const providerRank = (provider) => {
  const market = MARKET_PROVIDERS.indexOf(provider);
  if (market !== -1) return market;
  return provider === 'prizepicks' ? MARKET_PROVIDERS.length : MARKET_PROVIDERS.length + 1;
};
const headlineFor = (player, stat) => {
  const providers = Object.keys(player.provenance)
    .filter((provider) => player.provenance[provider].includes(stat))
    .sort((a, b) => providerRank(a) - providerRank(b))
    .map((provider) => postedLine(player, provider, stat));
  const books = (player.bookLines?.[stat]?.books ?? []).map((entry) => entry.line);
  const lines = [...providers, ...books].filter((line) => line !== null);
  const count = (line) => lines.filter((other) => other === line).length;
  return lines.reduce(
    (lead, line) => (lead === null || count(line) > count(lead) ? line : lead),
    null,
  );
};

// "Best Over −106 at Novig, best Under −102 at Novig, line 26.5"; a side no
// source prices says so.
const priceLabel = (best) => {
  const side = (name, quote) =>
    quote
      ? `best ${name} ${formatPrice(quote.price)} at ${bookName(quote.provider)}`
      : `no ${name} price`;
  const label = `${side('Over', best.over)}, ${side('Under', best.under)}, line ${formatStat(best.line)}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
};

function RailPrices({ best }) {
  const side = (letter, quote) => (
    <span>
      {letter} {quote ? <b>{formatPrice(quote.price)}</b> : <b>—</b>}
      {quote && (
        <>
          {' '}
          <i>{bookMark(quote.provider)}</i>
        </>
      )}
    </span>
  );
  return (
    <span className="rail-price" role="group" aria-label={priceLabel(best)}>
      {best.offHeadline && (
        <>
          <em>books {formatStat(best.line)}</em>{' '}
        </>
      )}
      {side('o', best.over)} {side('u', best.under)}
    </span>
  );
}

// The stat in words, for the Last 5 pill's label.
const STAT_WORDS = {
  PTS: 'points',
  REB: 'rebounds',
  AST: 'assists',
  '3PM': 'threes made',
  FGA: 'field goal attempts',
  FG2A: 'two-point attempts',
  FG3A: 'three-point attempts',
  FGM: 'field goals made',
  FG2M: 'two-pointers made',
  FTA: 'free throw attempts',
  FTM: 'free throws made',
  PRA: 'points, rebounds and assists',
  PA: 'points and assists',
  PR: 'points and rebounds',
  RA: 'rebounds and assists',
  TOV: 'turnovers',
  STL: 'steals',
  BLK: 'blocks',
  STKS: 'steals and blocks',
};
const statWords = (stat) => STAT_WORDS[stat] ?? categoryLabel(stat);

// Game-log Line Types are market keys except 3PM, which they spell FG3M.
const LINE_TYPE_FOR_STAT = { '3PM': 'FG3M' };

// His Matchup Score beside his name: signed, toned, and underlined when thin.
// It sits above the row's button so its label shows on hover, so a click on it
// opens the card the way the rest of the row does.
function RailScore({ score, onClick }) {
  const percent = score === null ? null : formatScorePercent(score.value);
  const label =
    percent === null
      ? 'Matchup Score unavailable'
      : `Matchup Score ${percent}${score.thin ? ' · thin sample' : ''}`;
  const tone = score === null ? 'tone-flat' : toneClass(Math.round(score.value * 100));
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`rail-score ${tone}${score?.thin ? ' thin' : ''}`}
      onClick={onClick}
    >
      {percent ?? '—'}
    </span>
  );
}

const L5_SLOTS = 5;
const L5_SLOT_WIDTH = 9;
const L5_BAR_WIDTH = 7;
const L5_HEIGHT = 16;
const L5_STUB = 1.5;

/*
 * His last five games as five bars against the mark (the line, or his season
 * average without one), oldest left. Games he has not played in the Evidence
 * season are grey stubs on the left; it is never topped up from another season.
 */
function LastFivePill({ games, stat, mark, name, to }) {
  const values = games.map((game) => game.stats[stat]);
  const missing = L5_SLOTS - values.length;
  const slots = [...Array(missing).fill(null), ...values];
  const words = values.map(formatStat);
  if (missing > 0) words.push(`${missing} ${missing === 1 ? 'game' : 'games'} not played`);
  const top = Math.max(...values, mark ?? 0, 1) * 1.1;
  const y = (value) => L5_HEIGHT - (value / top) * L5_HEIGHT;
  const width = L5_SLOTS * L5_SLOT_WIDTH;
  return (
    <Link
      className="rail-l5"
      to={to}
      aria-label={`Last 5 ${statWords(stat)}: ${words.join(', ')}. Open ${name}'s game logs.`}
    >
      L5
      <svg
        width={width}
        height={L5_HEIGHT}
        viewBox={`0 0 ${width} ${L5_HEIGHT}`}
        aria-hidden="true"
      >
        {slots.map((value, index) =>
          value === null ? (
            <rect
              key={index}
              className="rail-l5-stub"
              x={index * L5_SLOT_WIDTH}
              y={L5_HEIGHT - L5_STUB}
              width={L5_BAR_WIDTH}
              height={L5_STUB}
              rx="0.75"
            />
          ) : (
            <rect
              key={index}
              className={`rail-l5-bar ${mark === null ? 'tone-flat' : toneClass(value - mark)}`}
              x={index * L5_SLOT_WIDTH}
              y={Math.min(y(value), L5_HEIGHT - L5_STUB)}
              width={L5_BAR_WIDTH}
              height={Math.max(L5_HEIGHT - y(value), L5_STUB)}
              rx="1"
            />
          ),
        )}
        {mark !== null && (
          <line className="rail-l5-mark" x1="0" x2={width} y1={y(mark)} y2={y(mark)} />
        )}
      </svg>
      <ArrowUpRight size={12} strokeWidth={2.4} aria-hidden="true" />
    </Link>
  );
}

function RailRow({
  player,
  stat,
  historical,
  windowKey,
  injury,
  selected,
  onSelect,
  register,
  season,
}) {
  const serializedPlayerId = String(player.id);
  // Game Logs name the season the Matchup read, since their own default may differ,
  // and open on the stat this rail shows.
  const gameLogsPath = `/?${withLineType(
    filterSetToSearchParams({ player_name: player.name, season_filter: season ?? undefined }),
    LINE_TYPE_FOR_STAT[stat] ?? stat,
  )}`;
  const injuryBadge = injury && (
    <span className="injury-badge">{injury.status || injury.rawStatus}</span>
  );
  const noLine = player.playerSource === ROTATION_SOURCE && (
    <span className="rail-no-line" title="No line in CourtAI’s books">
      no line
    </span>
  );
  const openButton = (
    // The whole row opens the selection card; its links sit above it.
    <button
      ref={(node) => register(serializedPlayerId, node)}
      type="button"
      className="rail-row-open"
      aria-expanded={selected}
      aria-controls="matchup-selection-card"
      aria-label={selected ? 'Selected' : 'Open selection card'}
      onClick={() => onSelect(player)}
    />
  );
  const rowClass = `rail-row${selected ? ' selected' : ''}`;

  if (historical) {
    const seasonAverage = stat === 'PTS' ? player.seasonScoring : null;
    const focal = player.focalGameLine;
    const did = focal && Object.hasOwn(focal.stats, stat) ? focal.stats[stat] : null;
    const delta =
      did !== null && seasonAverage !== null ? Math.round((did - seasonAverage) * 10) / 10 : null;
    return (
      <article aria-label={`${player.name} player`} className={rowClass}>
        <div className="rail-row-name">
          <h3>
            <Link
              aria-label={`${player.name} game logs`}
              className="player-game-logs"
              to={gameLogsPath}
            >
              {player.name}
              <ArrowUpRight size={12} strokeWidth={2.4} aria-hidden="true" />
            </Link>
          </h3>
          <p>
            {focal ? `${Math.round(focal.minutes)} min` : 'Minutes unavailable'}
            {delta !== null && (
              <em className={toneClass(delta)}>
                {' · '}
                {delta > 0 ? '+' : delta < 0 ? '−' : '±'}
                {Math.abs(delta).toFixed(1)} vs his season average
              </em>
            )}
          </p>
        </div>
        <div className="rail-row-value">
          <b>{did === null ? '—' : formatStat(did)}</b>
          <small>{stat}</small>
        </div>
        {openButton}
      </article>
    );
  }

  // Before the game: his line beside his season average, or the average alone
  // when no source posts a line; then his last five against that number.
  const headline = headlineFor(player, stat);
  const seasonAverage = seasonAverageFor(player, stat);
  const mark = headline ?? seasonAverage;
  const caption =
    headline !== null
      ? seasonAverage !== null
        ? `${seasonAverage.toFixed(1)} avg`
        : null
      : seasonAverage !== null
        ? 'season avg'
        : null;
  const best = bestPrices(player, stat, headline);
  const prices = best && (best.over || best.under) ? <RailPrices best={best} /> : null;
  const lastFive =
    player.lastFiveGames && player.statCategories.includes(stat) ? (
      <LastFivePill
        games={player.lastFiveGames}
        stat={stat}
        mark={mark}
        name={player.name}
        to={gameLogsPath}
      />
    ) : null;
  return (
    <article aria-label={`${player.name} player`} className={`${rowClass} rail-row-upcoming`}>
      <div className="rail-row-name">
        <h3>
          <Link
            aria-label={`${player.name} game logs`}
            className="player-game-logs"
            to={gameLogsPath}
          >
            {player.name}
          </Link>
        </h3>{' '}
        <RailScore score={scoreFor(player, stat, windowKey)} onClick={() => onSelect(player)} />
        {(injuryBadge || noLine) && (
          <p>
            {injuryBadge}
            {noLine}
          </p>
        )}
      </div>
      <div className="rail-row-value">
        <b>{mark === null ? '—' : formatStat(mark)}</b>
        {caption && <small>{caption}</small>}
      </div>
      {(lastFive || prices) && (
        <div className="rail-row-foot">
          {lastFive}
          {prices}
        </div>
      )}
      {openButton}
    </article>
  );
}

/*
 * One stat at a time: the selected tab's, points on All. After the game each
 * row leads with what he did; before it, with his posted line, or his season
 * average when no source has posted a number.
 */
function PlayerRail({
  players,
  teamTricode,
  injuries,
  historical,
  unavailableMessage,
  market,
  windowKey,
  targetableCount,
  selectedId,
  onSelect,
  registerTrigger,
  headingRef,
  season,
  unscored,
}) {
  const stat = market === 'All' ? 'PTS' : market;
  const injuryById = new Map(
    injuries.teams.flatMap((team) => team.entries).map((entry) => [entry.id, entry]),
  );
  const scoped = players
    .filter((player) => listsUnder(player, market))
    .sort((a, b) => {
      if ((a.seasonScoring === null) !== (b.seasonScoring === null)) {
        return a.seasonScoring === null ? 1 : -1;
      }
      return (b.seasonScoring ?? 0) - (a.seasonScoring ?? 0) || a.name.localeCompare(b.name);
    });
  // A Rotation Player is listed for his minutes, not his line, so a rail that
  // holds one is not called targetable (crf04/statsplus#459).
  const noLineCount = players.filter((player) => player.playerSource === ROTATION_SOURCE).length;
  const label = historical ? 'Players in game' : noLineCount ? 'Players' : 'Targetable players';
  const count =
    targetableCount === null
      ? ''
      : noLineCount
        ? ` · ${targetableCount} with a line, ${noLineCount} without`
        : ` · ${targetableCount} targetable returned`;
  return (
    <aside className="player-rail" aria-label={label}>
      <div className="rail-heading">
        <p className="matchup-eyebrow">
          {label}
          {!historical && <HelpTip tip={noLineCount ? 'matchupRailRotation' : 'matchupRail'} />}
        </p>
        {/* Focus lands here when a closed card's own row is not on screen. */}
        <h2 ref={headingRef} tabIndex={-1}>
          {teamTricode ? `${teamTricode} · ` : ''}
          {categoryLabel(stat)}
        </h2>
        <p className="rail-count">
          {unscored ? 'By season points' : 'By season scoring'}
          {count}
        </p>
      </div>
      {unavailableMessage ? (
        <p className="honest-empty">{unavailableMessage}</p>
      ) : scoped.length === 0 ? (
        <p className="honest-empty">
          {historical
            ? 'No participants are available for this Stat Category.'
            : 'No posted players are available for this market.'}
        </p>
      ) : (
        <div className="player-list">
          {scoped.map((player) => (
            <RailRow
              key={player.id}
              player={player}
              stat={stat}
              historical={historical}
              windowKey={windowKey}
              injury={historical ? undefined : injuryById.get(player.injuryBadgeRef)}
              selected={selectedId === String(player.id)}
              onSelect={onSelect}
              register={registerTrigger}
              season={season}
            />
          ))}
        </div>
      )}
    </aside>
  );
}

/* ---------------------------- Defense Sheet ---------------------------- */

const SHEET_BASES = [
  'playTypes',
  'shotTypes',
  'shotZones',
  'assistLocations',
  'traditional',
  'reboundTypes',
];
const BASE_LABELS = {
  playTypes: 'Play types',
  shotTypes: 'Shot types',
  shotZones: 'Shot zones',
  assistLocations: 'Assists by location',
  traditional: 'Box score',
  reboundTypes: 'Rebound Types',
};
// Each category names its measures once, in its header row.
const BASE_COLUMNS = {
  playTypes: ['Points', 'Turnovers forced', 'FT trips allowed'],
  shotTypes: ['Attempts', 'Makes'],
  shotZones: ['Attempts', 'Makes'],
  assistLocations: ['Allowed'],
  traditional: ['Allowed'],
  reboundTypes: ['Allowed'],
};
const MEASURE_COLUMNS = {
  PTS: 'Points',
  FGA: 'Attempts',
  FG2A: 'Attempts',
  FG3A: 'Attempts',
  FGM: 'Makes',
  FG2M: 'Makes',
  FG3M: 'Makes',
  TOV: 'Turnovers forced',
  FTT: 'FT trips allowed',
};
// Play-type measures a window may lack (crf04/statsplus#416), as a sentence names them.
const OPTIONAL_PLAY_TYPE_MEASURES = { TOV: 'turnovers forced', FTT: 'FT trips allowed' };
// Bases that publish no rows while unavailable still belong to these markets.
const BASE_MARKETS = { reboundTypes: ['REB', 'PR', 'RA', 'PRA'] };
const SHARE_LABELS = {
  playTypes: 'possessions',
  shotZones: 'FGA',
  shotTypes: 'FGA',
  assistLocations: 'assists',
  reboundTypes: 'rebounds',
};

const rowMeasure = (row) => (row.key.includes(':') ? row.key.split(':')[1] : null);
// Catch-and-shoot 2s and under-10-ft 3s are too rare to read.
const isRareShotType = (row) => /^(Catch and Shoot:FG2|Less Than 10 ft:FG3)/.test(row.key);
const columnOf = (row) => MEASURE_COLUMNS[rowMeasure(row)] || 'Allowed';

/*
 * One sheet line per slice, its measures side by side. A shot type carries 2-
 * and 3-point measures, so each shot value is its own line ("Catch-and-shoot
 * 3s") pairing its attempts with its makes.
 */
const groupBySlice = (base, rows) => {
  const groups = new Map();
  for (const row of rows) {
    const shotValue = base === 'shotTypes' ? /^FG([23])/.exec(rowMeasure(row) || '')?.[1] : null;
    const id = shotValue ? `${row.sliceKey} ${shotValue}s` : row.sliceKey;
    if (!groups.has(id)) {
      const name = sliceName(row.sliceKey);
      groups.set(id, {
        id,
        sliceKey: row.sliceKey,
        shotValue: shotValue || null,
        name: shotValue ? `${name} ${shotValue}s` : name,
        rows: [],
      });
    }
    groups.get(id).rows.push(row);
  }
  return [...groups.values()];
};

// 30 allows the most, 1 the fewest.
const ordinal = (n) => {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
};
const rankWords = (rank) =>
  rank === 30
    ? 'allows the most'
    : rank === 1
      ? 'allows the fewest'
      : rank >= 16
        ? `allows the ${ordinal(31 - rank)} most`
        : `allows the ${ordinal(rank)} fewest`;
const formatRelative = (value) => {
  if (value === null) return '—';
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
};
const cellTitle = (stat) =>
  [
    `${stat.allowedPer48.toFixed(1)} per 48`,
    `${stat.sigmaDeviation > 0 ? '+' : ''}${stat.sigmaDeviation.toFixed(1)}σ`,
    `rank ${stat.rank} of 30 (30 allows the most)`,
    ...(stat.percentVsLeagueAverage === null ? [UNAVAILABLE_RELATIVE_LABEL] : []),
  ].join(' · ');

/*
 * The league average a slice is read against is published on the diet fact
 * itself, so it is the same number for every player who has that slice. Any one
 * of them answers for the slice; a slice nobody in the pool has, or one the
 * backend publishes no league average for, has no line to start a Target from.
 */
const sliceLeagueAverageShare = (players, base, sliceKey) => {
  for (const player of players) {
    const share = findDietShare(player, base, sliceKey)?.leagueAverageShare;
    if (typeof share === 'number') return share;
  }
  return null;
};

// Who leans on a slice more than the league does, most first. Players below
// league are left off: the sheet lists who a soft spot is for. A shot type row
// reads his twos or threes of it, not the whole shot type.
const leansFor = (players, base, sliceKey, shotValue, market) =>
  SHARE_LABELS[base]
    ? players
        .filter((player) => listsUnder(player, market))
        .flatMap((player) => {
          const share = getDisplayableDietShare(player, base, sliceKey, shotValue);
          if (!share || share.sigmaDeviation <= 0) return [];
          const volume = dietBaseVolumePerGame(player, base);
          return [{ player, share, thin: isThinDietShare(base, volume), volume }];
        })
        .sort((a, b) => b.share.sigmaDeviation - a.share.sigmaDeviation)
    : [];

function SheetCell({ row, windowKey }) {
  const stat = row[windowKey];
  return (
    <div className="sheet-cell" title={cellTitle(stat)}>
      <b className={toneClass(stat.percentVsLeagueAverage)}>
        {formatRelative(stat.percentVsLeagueAverage)}
      </b>
      <span
        className="rank-track"
        role="img"
        aria-label={`Rank ${stat.rank} of 30: ${rankWords(stat.rank)}`}
      >
        <i style={{ left: `${((stat.rank - 1) / 29) * 100}%`, '--rank': stat.rank }}>{stat.rank}</i>
      </span>
    </div>
  );
}

const sentenceSliceName = (row) => {
  const name = sliceName(row.sliceKey);
  return /^[A-Z][a-z]/.test(name) ? name.toLowerCase() : name;
};

// A play-type measure missing from every slice is named once for the base.
const missingRowNames = (base, rows, missingRows) => {
  if (base !== 'playTypes')
    return new Intl.ListFormat('en').format(missingRows.map(sentenceSliceName));
  return new Intl.ListFormat('en').format(
    Object.entries(OPTIONAL_PLAY_TYPE_MEASURES).flatMap(([measure, phrase]) => {
      const missing = missingRows.filter((row) => rowMeasure(row) === measure);
      if (!missing.length) return [];
      const all = missing.length === rows.filter((row) => rowMeasure(row) === measure).length;
      const slices = all
        ? 'play-type'
        : new Intl.ListFormat('en').format(missing.map(sentenceSliceName));
      return [`${slices} ${phrase}`];
    }),
  );
};

function DefenseSheet({
  team,
  players,
  market,
  windowKey,
  deviation,
  selectedPlayer,
  surfaceAvailability,
  windowName,
  windowSection,
  readSeason,
  trailing,
  seasonContext,
  onCapture,
  unscored,
  historical,
}) {
  const inMarket = (row) => market === 'All' || row.markets.includes(market);
  let hidden = 0;
  const sections = SHEET_BASES.filter((base) => team.defenseSheet[base]).map((base) => {
    // Play types read by points only; the possession rows repeat the same story.
    const rows = team.defenseSheet[base].filter(
      (row) =>
        !(base === 'playTypes' && rowMeasure(row) === 'POSS') &&
        !(base === 'shotTypes' && isRareShotType(row)),
    );
    const marketRows = rows.filter(inMarket);
    const availability = surfaceAvailability[base][windowKey];
    if (availability.status !== 'available') {
      return {
        base,
        availability,
        // An unavailable base may carry no rows to name its markets, so the
        // markets it supports decide whether this selection is waiting on it.
        relevant:
          marketRows.length > 0 ||
          (BASE_MARKETS[base] ? market === 'All' || BASE_MARKETS[base].includes(market) : false),
        missingRows: [],
        groups: [],
      };
    }
    const missingRows = ['traditional', 'playTypes'].includes(base)
      ? marketRows.filter((row) => row[windowKey] === null)
      : [];
    // A play-type measure shows only under its markets, and only where this window has it.
    const columns = BASE_COLUMNS[base].filter(
      (column) =>
        base !== 'playTypes' ||
        marketRows.some((row) => row[windowKey] !== null && columnOf(row) === column),
    );
    const lead = (group) => {
      const values = group.rows
        .filter(inMarket)
        .map((row) => row[windowKey].percentVsLeagueAverage)
        .filter((value) => value !== null);
      return values.length ? Math.max(...values) : null;
    };
    const groups = groupBySlice(
      base,
      rows.filter((row) => row[windowKey] !== null),
    )
      .filter((group) => group.rows.some(inMarket))
      .filter((group) => {
        const shown = group.rows
          .filter(inMarket)
          .some((row) => Math.abs(row[windowKey].sigmaDeviation) >= deviation);
        if (!shown) hidden += 1;
        return shown;
      })
      // Softest spot first; a slice with no league comparison reads last.
      .map((group) => ({ ...group, lead: lead(group) }))
      .sort((a, b) => {
        if ((a.lead === null) !== (b.lead === null)) return a.lead === null ? 1 : -1;
        return (b.lead ?? 0) - (a.lead ?? 0);
      });
    return {
      base,
      availability,
      relevant: marketRows.length > 0,
      rows,
      missingRows,
      columns,
      groups,
    };
  });
  const visibleCount = sections.reduce((total, section) => total + section.groups.length, 0);
  const hasNamedUnavailable = sections.some(
    (section) =>
      section.missingRows.length > 0 ||
      (section.availability.status !== 'available' && section.relevant),
  );
  return (
    <section className="defense-sheet" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading">
        <div className="help-tip-heading">
          <h2 id="defense-sheet-heading">What {team.tricode} allows</h2>
          <HelpTip tip="defenseSheet" />
        </div>
        <p>
          Compared with the league average, softest spots first.
          {hidden ? ` ${hidden} close to average hidden.` : ''}
        </p>
      </header>
      {unscored ? (
        <p className="honest-empty">
          {categoryLabel(market)} has no Matchup Score or Defense Sheet rows.
          {historical ? '' : ' Posted lines are in the rail.'}
        </p>
      ) : (
        visibleCount === 0 &&
        !hasNamedUnavailable && (
          <p className="honest-empty">No Defense Sheet rows match these controls.</p>
        )
      )}
      <div className="sheet-sections">
        {sections.map(({ base, availability, relevant, rows, missingRows, columns, groups }) => {
          const label = BASE_LABELS[base];
          const season = trailingSeason(
            availability.season ?? windowSection?.season,
            readSeason,
            trailing,
          );
          // The toggle names the shortest Last 15; a section covering more says so.
          const games =
            windowKey === 'last15' && availability.status === 'available'
              ? last15Games(availability, windowSection)
              : null;
          const title = (
            <div className="sheet-base-title">
              <h3 id={`base-${base}`}>{label}</h3>
              {season && (
                <span className="sheet-season">
                  {season} season
                  {/* Under an Evidence season a trailing section names its
                      own sample: no score borrows another input's count. */}
                  {seasonContext &&
                    ` · ${trailingSample(trailing.find((entry) => entry.servingSeason === season).teamGames)}`}
                </span>
              )}
              {games !== null && `Last ${games}` !== windowName && (
                <span className="sheet-season">Last {games}</span>
              )}
            </div>
          );
          if (availability.status !== 'available') {
            return relevant ? (
              <section className="sheet-base" key={base} aria-labelledby={`base-${base}`}>
                <div className="sheet-base-head">{title}</div>
                <p className="honest-empty">
                  {label} unavailable for {windowName}:{' '}
                  {surfaceReason(availability.unavailableReason, windowKey)}
                </p>
              </section>
            ) : null;
          }
          if (!groups.length && !missingRows.length) return null;
          return (
            <section
              className="sheet-base"
              key={base}
              aria-labelledby={`base-${base}`}
              style={{ '--cols': columns.length }}
            >
              <div className="sheet-base-head">
                {title}
                {columns.map((column) => (
                  <span key={column}>{column}</span>
                ))}
              </div>
              {groups.map((group) => {
                const why =
                  selectedPlayer &&
                  getDisplayableDietShare(selectedPlayer, base, group.sliceKey, group.shotValue);
                const leans = leansFor(players, base, group.sliceKey, group.shotValue, market);
                return (
                  <article
                    key={group.id}
                    className={`sheet-row${why ? ' selection-why' : ''}`}
                    aria-label={group.name}
                  >
                    <h4>{group.name}</h4>
                    {columns.map((column) => {
                      const row = group.rows.find((item) => columnOf(item) === column);
                      return row ? (
                        <SheetCell key={column} row={row} windowKey={windowKey} />
                      ) : (
                        <span key={column} className="sheet-cell-empty" />
                      );
                    })}
                    {/* The row is the evidence, so the Target is captured where
                        it is read: this team as the opponent, this slice as the
                        Qualifier. */}
                    {DIET_BASE_WIRE_NAMES[base] ? (
                      <button
                        type="button"
                        className="sheet-save"
                        aria-label={`Save ${group.name} as a Target`}
                        title="Save as Target"
                        onClick={() =>
                          onCapture({
                            opponent: team.tricode,
                            base: DIET_BASE_WIRE_NAMES[base],
                            sliceKey: group.sliceKey,
                            leagueAverageShare: sliceLeagueAverageShare(
                              players,
                              base,
                              group.sliceKey,
                            ),
                          })
                        }
                      >
                        <Bookmark size={16} strokeWidth={2} aria-hidden="true" />
                      </button>
                    ) : (
                      <span />
                    )}
                    {leans.length > 0 && (
                      <ul className="sheet-leans" aria-label={`Players leaning on ${group.name}`}>
                        {leans.map(({ player, share, thin, volume }) => (
                          <li
                            key={player.id}
                            className={thin ? 'lean-thin' : undefined}
                            title={`${Math.round(share.share * 100)}% of his ${SHARE_LABELS[base]}${
                              thin
                                ? ` · thin sample (${volume.toFixed(1)} ${SHARE_LABELS[base]} per game)`
                                : ''
                            }`}
                          >
                            <span>{player.name}</span> <b>{Math.round(share.share * 100)}%</b>
                            {thin && <em> · thin</em>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
              {groups.length > 0 && (
                <div className="sheet-legend" aria-hidden="true">
                  <span />
                  {columns.map((column) => (
                    <span key={column}>
                      <em>fewest</em>
                      <em>most</em>
                    </span>
                  ))}
                </div>
              )}
              {missingRows.length > 0 && (
                <p className="honest-empty">
                  Opponent {missingRowNames(base, rows, missingRows)} unavailable for {windowName}.
                </p>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}

const INJURY_STATUS_ORDER = ['Out', 'Doubtful', 'Questionable', 'Probable'];
const injuryStatus = (entry) => entry.status || entry.rawStatus || 'Unknown status';
const byInjuryStatus = (statuses) =>
  [...new Set(statuses)].sort((a, b) => {
    const rank = (status) =>
      INJURY_STATUS_ORDER.includes(status) ? INJURY_STATUS_ORDER.indexOf(status) : 99;
    return rank(a) - rank(b);
  });

/*
 * One line above the team tabs, so the report is seen before the rail. It
 * names who is out only on request; the full PDF stays one link away.
 */
function InjuryReport({ injuries, now }) {
  const [open, setOpen] = useState(false);
  const entries = injuries.teams.flatMap((team) => team.entries);
  if (entries.length === 0) {
    return <p className="injury-line">Injuries · none reported</p>;
  }
  const statuses = entries.map(injuryStatus);
  const summary = byInjuryStatus(statuses)
    .map((status) => `${statuses.filter((item) => item === status).length} ${status}`)
    .join(' · ');
  return (
    <section className="injury-line" aria-label="Injury report">
      <button
        type="button"
        className="injury-line-toggle"
        aria-expanded={open}
        aria-controls="injury-line-names"
        onClick={() => setOpen(!open)}
      >
        <span>Injuries · {summary}</span>
        <span className="injury-line-action">
          {open ? 'Hide' : 'Show'}
          <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div id="injury-line-names">
          {injuries.teams
            .filter((team) => team.entries.length)
            .map((team) => (
              <p key={team.tricode}>
                <b>{team.tricode}</b>
                {byInjuryStatus(team.entries.map(injuryStatus)).map((status) => (
                  <span key={status}>
                    <em className={`injury-status-${status.toLowerCase().replace(/\W+/g, '-')}`}>
                      {status}
                    </em>{' '}
                    {team.entries
                      .filter((entry) => injuryStatus(entry) === status)
                      .map((entry) => entry.playerName)
                      .join(', ')}
                  </span>
                ))}
              </p>
            ))}
          <small>
            {injuries.status} · as of {formatAge(injuries.retrievedAt, now)} ·{' '}
            <a href={injuries.sourceUrl} target="_blank" rel="noreferrer">
              {injuries.source}
            </a>
          </small>
        </div>
      )}
    </section>
  );
}

// Away first, then home, so the tabs read the same way as the title.
function TeamTabs({ matchup, defenseTeam, onSelect }) {
  const tabs = [matchup.game.away, matchup.game.home]
    .map((side) => matchup.teams.find((team) => team.teamId === side.teamId))
    .filter(Boolean);
  return (
    <div className="team-tabs" role="group" aria-label="Defense team">
      {tabs.map((team) => {
        const opponent = matchup.teams.find((other) => other.teamId !== team.teamId);
        return (
          <button
            type="button"
            key={team.teamId}
            aria-pressed={team.teamId === defenseTeam.teamId}
            onClick={() => onSelect(team.teamId)}
          >
            <span className="team-tab-name">
              {team.tricode} <small>defense</small>
            </span>
            {opponent && <span className="team-tab-sub">vs {opponent.tricode} players</span>}
          </button>
        );
      })}
    </div>
  );
}

const openingMarket = (markets) => (markets.includes('PTS') ? 'PTS' : 'All');

function Detail({ matchup, gameId, evidence }) {
  const { season } = evidence;
  const [searchParams, setSearchParams] = useSearchParams();
  const now = useMinuteNow(true);
  const homeTricode = matchup.game.home.tricode;
  const initialTeam =
    matchup.teams.find((team) => team.tricode === homeTricode) || matchup.teams[0];
  const defenseTeam =
    matchup.teams.find((team) => String(team.teamId) === searchParams.get('team')) || initialTeam;
  const windowKey =
    WINDOWS.find((item) => item.key === searchParams.get('window'))?.key ?? 'season';
  const deviation =
    DEVIATIONS.find((item) => String(item.value) === searchParams.get('deviation'))?.value ?? 1;
  const chosenMarket = searchParams.get('stat');
  const { variant: protoVariant } = useVariant(); // PROTOTYPE
  const protoTotal = isPrototypeActive() && protoVariant !== 'O';
  const selectedId = searchParams.get('player');
  const selectionTriggers = useRef(new Map());
  const previousSelectedId = useRef(null);
  const railHeading = useRef(null);
  const [selectionState, setSelectionState] = useState({
    status: 'idle',
    playerId: null,
    data: null,
    error: null,
  });
  const [capture, setCapture] = useState(null);
  const opposingTeam = matchup.teams.find((team) => team.teamId !== defenseTeam.teamId);
  const opposingTeamId = opposingTeam?.teamId;
  const experienceMode = matchup.experience.mode;
  const historical = experienceMode === 'historical';
  const sections = matchup.experience.sections;
  const poolAvailable = !['missing', 'unavailable'].includes(matchup.freshness.pool.status);
  const participantsAvailable = historical
    ? sections.participants.status === 'available'
    : poolAvailable;
  // Nobody is selectable when Participants are unavailable, so a deep link
  // cannot open a dossier the rail says this matchup does not have.
  const selectedPlayer =
    (participantsAvailable && matchup.players.find((player) => String(player.id) === selectedId)) ||
    null;
  // The Matchup Selection answers only for the Player Pool, so a Rotation
  // Player's card has no games-vs-opponent log to load.
  const noSelection = selectedPlayer?.playerSource === ROTATION_SOURCE;
  const opposingPlayers = useMemo(
    () =>
      participantsAvailable
        ? matchup.players.filter((player) => player.teamId === opposingTeamId)
        : [],
    [matchup.players, opposingTeamId, participantsAvailable],
  );
  const opposingGameTeam = [matchup.game.away, matchup.game.home].find(
    (team) => team.teamId === opposingTeamId,
  );
  const markets = useMemo(
    () => [
      'All',
      ...orderCategories([
        ...new Set(
          opposingPlayers.flatMap((player) => [
            ...player.statCategories,
            ...Object.keys(player.scores),
          ]),
        ),
      ]),
    ],
    [opposingPlayers],
  );
  // The page opens on points when the players on the sheet's other side have
  // points, and the rail reads the same stat the sheet is filtered to.
  // A chosen stat the other side does not have falls back the same way.
  const market = markets.includes(chosenMarket) ? chosenMarket : openingMarket(markets);
  // The decoder drops the score of a category with no Matchup Score.
  const unscoredMarket = opposingPlayers.some(
    (player) => player.statCategories.includes(market) && !Object.hasOwn(player.scores, market),
  );
  const shortest = shortestLast15(matchup);
  const windows = WINDOWS.map((item) =>
    item.key === 'last15' && shortest < 15 ? { ...item, label: `Last ${shortest}` } : item,
  );
  const windowName = windows.find((item) => item.key === windowKey).label;
  const last15Section = historical ? sections.last15Defense : null;
  const last15Blocked = Boolean(last15Section) && last15Section.status !== 'available';
  const injuriesAvailable = historical
    ? sections.injuries.status === 'available'
    : matchup.injuries.status !== 'unavailable';
  useEffect(() => {
    if (!selectedPlayer || noSelection) {
      setSelectionState({ status: 'idle', playerId: null, data: null, error: null });
      return undefined;
    }
    const controller = new AbortController();
    let current = true;
    setSelectionState({ status: 'loading', playerId: selectedPlayer.id, data: null, error: null });
    fetchMatchupSelection(gameId, selectedPlayer.id, selectedPlayer.statCategories, {
      signal: controller.signal,
      mode: experienceMode,
      focalGameLine: selectedPlayer.focalGameLine,
      ...(season ? { season } : {}),
    })
      .then((data) => {
        if (current)
          setSelectionState({ status: 'ready', playerId: selectedPlayer.id, data, error: null });
      })
      .catch((error) => {
        if (current && !isRequestCancelled(error))
          setSelectionState({
            status: 'error',
            playerId: selectedPlayer.id,
            data: null,
            error: `Unable to load selection logs. ${getRequestErrorMessage(error, 'Please try again.')}`,
          });
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [experienceMode, gameId, selectedPlayer, noSelection, season]);
  useEffect(() => {
    if (previousSelectedId.current && !selectedId) {
      // The stat in view can hide the row that opened the card (a deep link
      // to a player without it), so the rail heading keeps focus on the page.
      (selectionTriggers.current.get(previousSelectedId.current) || railHeading.current)?.focus();
    }
    previousSelectedId.current = selectedId;
  }, [selectedId]);
  const updateSelectedPlayer = (playerId) => {
    const serializedPlayerId = playerId === null ? null : String(playerId);
    if (serializedPlayerId === selectedId) return;
    const next = new URLSearchParams(searchParams);
    if (serializedPlayerId) next.set('player', serializedPlayerId);
    else next.delete('player');
    setSearchParams(next, { replace: false });
  };
  // Settings replace the current entry, so Back from Game Logs returns to them
  // without stepping back through each change.
  const updateSetting = (param, value, defaultValue) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === defaultValue) next.delete(param);
        else next.set(param, String(value));
        return next;
      },
      { replace: true },
    );
  const registerTrigger = (playerId, node) => {
    if (node) selectionTriggers.current.set(playerId, node);
    else selectionTriggers.current.delete(playerId);
  };
  return (
    <>
      <header className="matchup-heading">
        <div>
          <Link
            to={withSeason(
              `/matchups?date=${getTodaySlateDate(new Date(matchup.game.scheduledAt))}`,
              evidence.linked,
            )}
          >
            ← Back to slate
          </Link>
          <p className="matchup-eyebrow">
            Matchup
            <HelpTip tip="matchupPage" />
          </p>
          <h1>
            {matchup.game.away.tricode} @ {matchup.game.home.tricode}
          </h1>
        </div>
        <MatchupSummary matchup={matchup} now={now} />
      </header>
      <EvidenceSeasonBar evidence={evidence} />
      {matchup.game.preseason && (
        <p
          role="note"
          aria-label="Preseason matchup caveat"
          className="matchup-warning preseason-caveat"
        >
          Preseason matchup — current-season samples may be limited.
        </p>
      )}
      <div className="detail-grid">
        <div className="matchup-sidebar">
          {/* An injury report nobody has is named in the summary sentence. */}
          {injuriesAvailable && <InjuryReport injuries={matchup.injuries} now={now} />}
          <TeamTabs
            matchup={matchup}
            defenseTeam={defenseTeam}
            onSelect={(teamId) => updateSetting('team', teamId, initialTeam.teamId)}
          />
          <PlayerRail
            players={opposingPlayers}
            teamTricode={opposingTeam?.tricode}
            injuries={matchup.injuries}
            historical={historical}
            unavailableMessage={
              historical && !participantsAvailable ? sectionReason(sections.participants) : null
            }
            market={market}
            windowKey={windowKey}
            targetableCount={
              !historical && poolAvailable
                ? (opposingGameTeam?.targetablePlayerCount ?? null)
                : null
            }
            selectedId={selectedId}
            onSelect={(player) => updateSelectedPlayer(player.id)}
            registerTrigger={registerTrigger}
            headingRef={railHeading}
            season={season ?? matchup.asOfSeason ?? evidence.defaultSeason}
            unscored={unscoredMarket}
          />
        </div>
        <div className="matchup-workspace">
          <section className="detail-controls" aria-label="Defense Sheet controls">
            <div className="control-row">
              <div className="control-group">
                <span className="control-label">
                  <span aria-hidden="true">Window</span>
                  <HelpTip tip="matchupWindow" />
                </span>
                <div className="segmented" role="group" aria-label="Stat window">
                  {windows.map((item) => (
                    <button
                      type="button"
                      aria-pressed={windowKey === item.key}
                      disabled={item.key === 'last15' && last15Blocked}
                      title={
                        item.key === 'last15' && last15Blocked
                          ? sectionReason(last15Section)
                          : undefined
                      }
                      key={item.key}
                      onClick={() => updateSetting('window', item.key, 'season')}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              {!protoTotal && (
              <div className="control-group">
                <span className="control-label">
                  <span aria-hidden="true">Show</span>
                  <HelpTip tip="matchupShow" />
                </span>
                <div className="segmented" role="group" aria-label="Deviation filter">
                  {DEVIATIONS.map((item) => (
                    <button
                      type="button"
                      aria-pressed={deviation === item.value}
                      key={item.value}
                      onClick={() => updateSetting('deviation', item.value, 1)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              )}
            </div>
            <div
              className="market-tabs"
              role="group"
              aria-label={historical ? 'Stat category' : 'Market'}
            >
              {markets.map((item) => (
                <button
                  type="button"
                  aria-pressed={market === item}
                  aria-label={categoryLabel(item)}
                  title={categoryLabel(item)}
                  key={item}
                  onClick={() => updateSetting('stat', item, openingMarket(markets))}
                >
                  {item}
                </button>
              ))}
            </div>
          </section>
          {selectedId && !selectedPlayer && (
            <p role="alert" className="selection-card">
              That player is not available in this matchup.
            </p>
          )}
          {selectedPlayer && (
            <SelectionCard
              player={selectedPlayer}
              game={matchup.game}
              selection={selectionState.playerId === selectedPlayer.id ? selectionState.data : null}
              status={
                noSelection
                  ? 'ready'
                  : selectionState.playerId === selectedPlayer.id
                    ? selectionState.status
                    : 'loading'
              }
              error={selectionState.error}
              windowKey={windowKey}
              windowName={windowName}
              response={matchup.response}
              sheetMarket={market}
              whyRelevant={selectedPlayer.teamId !== defenseTeam.teamId}
              historical={historical}
              onClose={() => updateSelectedPlayer(null)}
            />
          )}
          {/* A historical Defense Sheet is governed by its own Surface
              availability, so the generic legacy stats marker never suppresses
              it. The live journey keeps the gate it has always had. */}
          {!historical && matchup.freshness.stats.status === 'missing' ? (
            <section className="defense-sheet" aria-labelledby="defense-sheet-heading">
              <h2 id="defense-sheet-heading">What {defenseTeam.tricode} allows</h2>
              <p className="honest-empty">Defense Sheet unavailable because stats are missing.</p>
            </section>
          ) : protoTotal ? (
            <TotalView
              variant={protoVariant}
              teams={matchup.teams}
              game={matchup.game}
              defenseTeam={defenseTeam}
              team={defenseTeam}
              players={opposingPlayers}
              markets={markets}
              market={market}
              windowKey={windowKey}
              onTeam={(teamId) => updateSetting('team', teamId, initialTeam.teamId)}
              onMarket={(value) => updateSetting('stat', value, openingMarket(markets))}
              h={{
                SHEET_BASES,
                BASE_LABELS,
                BASE_COLUMNS,
                groupBySlice,
                columnOf,
                rowMeasure,
                isRareShotType,
                leansFor,
                cellTitle,
              }}
            />
          ) : (
            <DefenseSheet
              team={defenseTeam}
              players={opposingPlayers}
              market={market}
              windowKey={windowKey}
              deviation={deviation}
              selectedPlayer={selectedPlayer?.teamId !== defenseTeam.teamId ? selectedPlayer : null}
              surfaceAvailability={matchup.league.surfaceAvailability}
              windowName={windowName}
              windowSection={sections?.[WINDOW_SECTIONS[windowKey]]}
              // The season the Matchup reads as its own: an explicit Evidence
              // season, else the Published Season. A section serving another
              // while its family trails is badged.
              readSeason={matchup.seasonContext?.selectedSeason ?? matchup.asOfSeason}
              trailing={matchup.trailing}
              seasonContext={matchup.seasonContext}
              onCapture={setCapture}
              unscored={unscoredMarket}
              historical={historical}
            />
          )}
        </div>
      </div>
      {/* The capture's Lab reads the season this Matchup's evidence is for,
          as a link to it or as its default. */}
      {isPrototypeActive() && <PrototypeSwitcher />}
      <TargetCaptureModal
        capture={capture}
        hostSeason={{
          kind: evidence.linked ? 'linked' : 'default',
          season: matchup.seasonContext?.selectedSeason ?? matchup.asOfSeason ?? evidence.reads,
        }}
        onHide={() => setCapture(null)}
      />
    </>
  );
}

export default function MatchupDetailPage() {
  const { gameId } = useParams();
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [state, setState] = useState({ status: 'idle', matchup: null, error: null });
  const evidence = useEvidenceSeason({ newestUpTo: seasonOfGameId(gameId) });
  const { ready: evidenceReady, season } = evidence;
  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      setState({ status: 'idle', matchup: null, error: null });
      return undefined;
    }
    if (!evidenceReady) return undefined;
    const controller = new AbortController();
    setState({ status: 'loading', matchup: null, error: null });
    fetchMatchup(gameId, { signal: controller.signal, ...(season ? { season } : {}) })
      .then((matchup) => setState({ status: 'ready', matchup, error: null }))
      .catch((error) => {
        if (!isRequestCancelled(error))
          setState({
            status: 'error',
            matchup: null,
            error: getRequestErrorMessage(error, 'Unable to load this matchup. Please try again.'),
            refusal: isSeasonRefusal(error) ? error : null,
          });
      });
    return () => controller.abort();
  }, [authLoading, gameId, isAuthenticated, evidenceReady, season]);

  if (!authLoading && !isAuthenticated) {
    return (
      <main className="matchup-page signed-out-detail">
        <h1>Sign in to view this matchup</h1>
        <p>
          A free account unlocks Defense Sheets and player data. Sign up with Google to open it.
        </p>
        <LoginButton size="sm" label="Sign up free" />
      </main>
    );
  }
  return (
    <main className="matchup-page">
      {state.status === 'loading' && <p role="status">Loading matchup…</p>}
      {state.status === 'error' &&
        (state.refusal ? (
          <>
            <EvidenceSeasonBar evidence={evidence} />
            {/* A refused season has no Matchup to show, not an empty one. */}
            <SeasonRefusal
              selectedSeason={state.refusal.selectedSeason ?? season}
              gameSeason={state.refusal.gameSeason}
              defaultSeason={evidence.defaultSeason}
              onShowDefault={() => evidence.choose(evidence.defaultSeason)}
            />
          </>
        ) : (
          <p role="alert">
            <ErrorMessage message={state.error} />
          </p>
        ))}
      {state.status === 'ready' && (
        <Detail matchup={state.matchup} gameId={gameId} evidence={evidence} />
      )}
    </main>
  );
}
