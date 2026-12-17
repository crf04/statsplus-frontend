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
  UNAVAILABLE_RELATIVE_LABEL,
  bookMark,
  bookName,
  categoryLabel,
  findDietShare,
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
import { formatPrice } from './linePrices';
import SelectionCard from './SelectionCard';
import { quoteFor } from './quote';
import TeamBadge from './TeamBadge';
import { team as teamInfo } from './teams';
import TargetCaptureModal from '../targets/TargetCaptureModal';
import '../readings.css';
import './MatchupDetailPage.css';
import ErrorMessage from '../feedback/ErrorMessage';
import HelpTip from '../help/HelpTip';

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
  new Date(game.scheduledAt)
    .toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
    .replace(',', '');
const clock = (iso) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const gameStatus = (game) =>
  game.status === 'final'
    ? 'Final'
    : game.status === 'postponed'
      ? 'Postponed'
      : clock(game.scheduledAt);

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
          {gameDay(game)} · {gameStatus(game)}{' '}
          <span>
            · Full-season defense ranks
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
        {gameDay(game)} · {gameStatus(game)}
        {!books.length && ' · No lines yet'}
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

// "Washington Wizards" → "Wizards"; two-word nicknames keep both words.
const TWO_WORD_NICKNAMES = ['Trail Blazers'];
const nickname = (tricode) => {
  const name = teamInfo(tricode)?.name;
  if (!name) return tricode;
  return TWO_WORD_NICKNAMES.find((nick) => name.endsWith(nick)) ?? name.split(' ').at(-1);
};

// A player belongs under every market he holds a line in or has a Matchup
// Score for: the Matchup scores markets CourtAI has no line for (statsplus#457).
const listsUnder = (player, market) =>
  market === 'All' ||
  player.statCategories.includes(market) ||
  Object.hasOwn(player.scores, market);

// His season average in the stat. A backend that does not serve
// `season_averages` still has his points, as `season_scoring`.
const seasonAverageFor = (player, stat) => {
  if (!player.seasonAverages) return stat === 'PTS' ? player.seasonScoring : null;
  return Object.hasOwn(player.seasonAverages, stat) ? player.seasonAverages[stat] : null;
};

// Game-log Line Types are market keys except 3PM, which they spell FG3M.
const LINE_TYPE_FOR_STAT = { '3PM': 'FG3M' };

// The source behind a quoted line, as its two-letter mark; its name on hover.
function QuoteMark({ source }) {
  return (
    <i className="quote-mark" title={bookName(source)} aria-label={bookName(source)}>
      {bookMark(source)}
    </i>
  );
}

// "O −137  U −110": the Over and Under of the quoted line, never mixed sources.
function QuoteOdds({ quote }) {
  if (quote.over === null || quote.under === null) return null;
  return (
    <span className="quote-odds">
      <span>
        O <b>{formatPrice(quote.over)}</b>
      </span>
      <span>
        U <b>{formatPrice(quote.under)}</b>
      </span>
    </span>
  );
}

function RailRow({ player, stat, historical, injury, selected, onSelect, register, season }) {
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

  // Before the game: his name, his line and that source's Over and Under.
  const quote = quoteFor(player, stat);
  const headline = quote?.line ?? null;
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
        </h3>
        <p>
          {injuryBadge}
          {noLine}
        </p>
      </div>
      <div className="rail-row-value line-quote">
        {quote && <QuoteMark source={quote.source} />}
        <b>{headline === null ? '—' : formatStat(headline)}</b>
        {quote && <QuoteOdds quote={quote} />}
      </div>
      {openButton}
    </article>
  );
}

/*
 * Both teams' players, away first, each team by season scoring, one market at
 * a time (points on All). The team toggle narrows it to one side.
 */
const sortBySeasonScoring = (a, b) => {
  if ((a.seasonScoring === null) !== (b.seasonScoring === null)) {
    return a.seasonScoring === null ? 1 : -1;
  }
  return (b.seasonScoring ?? 0) - (a.seasonScoring ?? 0) || a.name.localeCompare(b.name);
};

function PlayerRail({
  players,
  teams,
  side,
  onSide,
  injuries,
  historical,
  unavailableMessage,
  market,
  selectedId,
  onSelect,
  registerTrigger,
  headingRef,
  season,
}) {
  const stat = market === 'All' ? 'PTS' : market;
  const injuryById = new Map(
    injuries.teams.flatMap((team) => team.entries).map((entry) => [entry.id, entry]),
  );
  const shown = teams.filter((team) => side === 'both' || String(team.teamId) === side);
  const groups = shown.map((team) => ({
    team,
    players: players
      .filter((player) => player.teamId === team.teamId && listsUnder(player, market))
      .sort(sortBySeasonScoring),
  }));
  const empty = groups.every((group) => group.players.length === 0);
  return (
    <aside className="player-rail" aria-label={historical ? 'Players in game' : 'Players'}>
      <div className="rail-heading">
        {/* Focus lands here when a closed card's own row is not on screen. */}
        <h2 ref={headingRef} tabIndex={-1} className="selection-visually-hidden">
          {categoryLabel(stat)}
        </h2>
        <div className="seg-control" role="group" aria-label="Players shown">
          {[
            { key: 'both', label: 'Both' },
            ...teams.map((team) => ({
              key: String(team.teamId),
              label: team.tricode,
            })),
          ].map((item) => (
            <button
              type="button"
              key={item.key}
              aria-pressed={side === item.key}
              onClick={() => onSide(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {unavailableMessage ? (
        <p className="honest-empty">{unavailableMessage}</p>
      ) : empty ? (
        <p className="honest-empty">
          {historical
            ? 'No participants are available for this Stat Category.'
            : 'No posted players are available for this market.'}
        </p>
      ) : (
        <div className="player-list">
          {groups.map(({ team, players: rows }, index) => (
            <section
              className="rail-team-group"
              key={team.teamId}
              aria-label={`${team.tricode} players`}
              hidden={rows.length === 0}
            >
              {/* The team's badge stands once, over its players. */}
              <h3 className="rail-team-head">
                <TeamBadge tricode={team.tricode} size="sm" />
                <span>{nickname(team.tricode)}</span>
                {/* The column names its measure once, at the first team. */}
                {!historical && groups.findIndex((group) => group.players.length) === index && (
                  <small aria-hidden="true">Line</small>
                )}
              </h3>
              {rows.map((player) => (
                <RailRow
                  key={player.id}
                  player={player}
                  stat={stat}
                  historical={historical}
                  injury={historical ? undefined : injuryById.get(player.injuryBadgeRef)}
                  selected={selectedId === String(player.id)}
                  onSelect={onSelect}
                  register={registerTrigger}
                  season={season}
                />
              ))}
            </section>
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
  defenseSwitch,
}) {
  const inMarket = (row) => market === 'All' || row.markets.includes(market);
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
    const inView = groupBySlice(
      base,
      rows.filter((row) => row[windowKey] !== null),
    ).filter((group) => group.rows.some(inMarket));
    const groups = inView
      .filter((group) => {
        const shown = group.rows
          .filter(inMarket)
          .some((row) => Math.abs(row[windowKey].sigmaDeviation) >= deviation);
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
      hidden: inView.length - groups.length,
    };
  });
  const hiddenCount = sections.reduce((total, section) => total + (section.hidden ?? 0), 0);
  const visibleCount = sections.reduce((total, section) => total + section.groups.length, 0);
  const hasNamedUnavailable = sections.some(
    (section) =>
      section.missingRows.length > 0 ||
      (section.availability.status !== 'available' && section.relevant),
  );
  return (
    <section className="defense-sheet" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading">
        <div className="sheet-title-row">
          <div className="help-tip-heading">
            <h2 id="defense-sheet-heading">What {team.tricode} allows</h2>
            <HelpTip tip="defenseSheet" />
          </div>
          {defenseSwitch}
        </div>
        <p>
          Compared with the league average, softest spots first.
          {hiddenCount ? ` ${hiddenCount} close to average hidden.` : ''}
        </p>
        {/* One legend for every track on the sheet. */}
        <p className="rank-legend" aria-hidden="true">
          <span>Rank</span>
          <em>1 fewest</em>
          <i className="rank-track" />
          <em>30 most</em>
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
      <SheetColumns>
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
              {missingRows.length > 0 && (
                <p className="honest-empty">
                  Opponent {missingRowNames(base, rows, missingRows)} unavailable for {windowName}.
                </p>
              )}
            </section>
          );
        })}
      </SheetColumns>
    </section>
  );
}

// Play types on the left, every other base stacked on the right; a narrow
// column, or a sheet with only one side, reads as one column.
function SheetColumns({ children }) {
  const shown = children.filter(Boolean);
  const left = shown.filter((node) => node.key === 'playTypes');
  const right = shown.filter((node) => node.key !== 'playTypes');
  return (
    <div
      className={`sheet-sections sheet-columns${left.length && right.length ? ' is-split' : ''}`}
    >
      {left.length > 0 && <div className="sheet-column">{left}</div>}
      {right.length > 0 && <div className="sheet-column">{right}</div>}
    </div>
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
        <span className="injury-line-action" aria-label={open ? 'Hide names' : 'Show names'}>
          <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />
        </span>
      </button>
      {open && (
        <div id="injury-line-names">
          {injuries.teams
            .filter((team) => team.entries.length)
            .map((team) => (
              <p key={team.tricode}>
                <b className="tricode">{team.tricode}</b>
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

// The sheet reads one defense; picking a player turns it to his opponent's.
function DefenseSwitch({ matchup, defenseTeam, onSelect }) {
  const teams = [matchup.game.away, matchup.game.home]
    .map((side) => matchup.teams.find((team) => team.teamId === side.teamId))
    .filter(Boolean);
  return (
    <div className="seg-control defense-switch" role="group" aria-label="Defense team">
      <span className="seg-label" aria-hidden="true">
        Defense
      </span>
      {teams.map((team) => (
        <button
          type="button"
          key={team.teamId}
          aria-label={`${team.tricode} defense`}
          aria-pressed={team.teamId === defenseTeam.teamId}
          onClick={() => onSelect(team.teamId)}
        >
          {team.tricode}
        </button>
      ))}
    </div>
  );
}

/* ---------------------------- Market control --------------------------- */

const MARKET_KEY = 'courtai:matchups-market';
const readStoredMarket = () => {
  try {
    return window.localStorage.getItem(MARKET_KEY);
  } catch {
    return null;
  }
};
const storeMarket = (market) => {
  try {
    window.localStorage.setItem(MARKET_KEY, market);
  } catch {
    // Private windows refuse storage; the pick still holds for this page.
  }
};
const PRIMARY_MARKETS = ['PTS', 'REB', 'AST', '3PM'];
const MORE_GROUPS = [
  { label: 'Defense', items: ['STL', 'BLK', 'TOV'] },
  { label: 'Shooting', items: ['FGA', 'FGM', 'FG2A', 'FG2M', 'FG3A', 'FTA', 'FTM'] },
  { label: 'Combos', items: ['PR', 'PA', 'RA', 'PRA', 'STKS'] },
];

/*
 * PTS REB AST 3PM, then More with every other market the game has. A market
 * picked from More stands as a fifth button until another is picked.
 */
function MarketControl({ markets, market, onPick, label }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' ? event.key === 'Escape' : !wrap.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const listed = new Set([...PRIMARY_MARKETS, ...MORE_GROUPS.flatMap((group) => group.items)]);
  const others = markets.filter((item) => item !== 'All' && !listed.has(item));
  const groups = [
    ...MORE_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => markets.includes(item)),
    })),
    { label: 'Other', items: others },
    { label: 'Every market', items: markets.includes('All') ? ['All'] : [] },
  ].filter((group) => group.items.length);
  const primary = PRIMARY_MARKETS.filter((item) => markets.includes(item));
  const buttons = primary.includes(market) ? primary : [...primary, market];
  const pick = (item) => {
    onPick(item);
    setOpen(false);
  };
  return (
    <div className="market-control" ref={wrap}>
      <div className="seg-control market-control-seg" role="group" aria-label={label}>
        {buttons.map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={market === item}
            aria-label={categoryLabel(item)}
            title={categoryLabel(item)}
            onClick={() => pick(item)}
          >
            {item}
          </button>
        ))}
        {groups.length > 0 && (
          <button
            type="button"
            className="market-more"
            aria-expanded={open}
            aria-controls="market-more-menu"
            onClick={() => setOpen(!open)}
          >
            More
            <ChevronDown size={13} strokeWidth={2.4} aria-hidden="true" />
          </button>
        )}
      </div>
      {open && (
        <div className="market-more-menu" id="market-more-menu">
          {groups.map((group) => (
            <div key={group.label} role="group" aria-label={group.label}>
              <span>{group.label}</span>
              {group.items.map((item) => (
                <button
                  type="button"
                  key={item}
                  aria-pressed={market === item}
                  aria-label={categoryLabel(item)}
                  title={categoryLabel(item)}
                  onClick={() => pick(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* The card's lead: his line with that source's Over and Under, then his
   average. The whole lead opens every source's odds directly beneath it. */
function CardLead({ player, stat, odds }) {
  const quote = quoteFor(player, stat);
  const average = seasonAverageFor(player, stat);
  const content = (
    <>
      <b>{quote ? formatStat(quote.line) : '—'}</b>
      {quote && <QuoteOdds quote={quote} />}
      {quote && <QuoteMark source={quote.source} />}
      <small>
        {quote ? stat : 'no line'}
        {average !== null && ` · ${average.toFixed(1)} avg`}
      </small>
    </>
  );
  if (!odds || odds.count === 0) return <div className="card-lead-line line-quote">{content}</div>;
  return (
    <button
      type="button"
      className="card-lead-line line-quote odds-trigger"
      aria-expanded={odds.open}
      aria-controls={odds.open ? odds.controls : undefined}
      onClick={odds.onToggle}
    >
      {content}
      <span className="odds-cue">
        {odds.count} {odds.count === 1 ? 'source' : 'sources'}
        <ChevronDown size={16} strokeWidth={2.2} aria-hidden="true" />
      </span>
    </button>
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
  const [chosenMarket, setChosenMarket] = useState(readStoredMarket);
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
  // With a player open, the right column shows him or the defense he faces.
  const [sideView, setSideView] = useState('player');
  useEffect(() => setSideView('player'), [selectedId]);
  const orderedTeams = [matchup.game.away, matchup.game.home]
    .map((side) => matchup.teams.find((team) => team.teamId === side.teamId))
    .filter(Boolean);
  const sideParam = searchParams.get('side');
  const side = orderedTeams.some((team) => String(team.teamId) === sideParam) ? sideParam : 'both';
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
  const allPlayers = useMemo(
    () => (participantsAvailable ? matchup.players : []),
    [matchup.players, participantsAvailable],
  );
  const opposingPlayers = useMemo(
    () => allPlayers.filter((player) => player.teamId === opposingTeamId),
    [allPlayers, opposingTeamId],
  );
  const markets = useMemo(
    () => [
      'All',
      ...orderCategories([
        ...new Set(
          allPlayers.flatMap((player) => [...player.statCategories, ...Object.keys(player.scores)]),
        ),
      ]),
    ],
    [allPlayers],
  );
  // The market is remembered across games; one this game lacks falls back to points.
  const market = markets.includes(chosenMarket) ? chosenMarket : openingMarket(markets);
  const pickMarket = (item) => {
    setChosenMarket(item);
    storeMarket(item);
  };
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
  // Opening a player also turns the sheet to the defense he faces.
  const updateSelectedPlayer = (player, extra = {}) => {
    const serializedPlayerId = player === null ? null : String(player.id);
    if (serializedPlayerId === selectedId && !Object.keys(extra).length) return;
    const next = new URLSearchParams(searchParams);
    if (serializedPlayerId) {
      next.set('player', serializedPlayerId);
      const opponent = matchup.teams.find((team) => team.teamId !== player.teamId);
      if (opponent && opponent.teamId !== initialTeam.teamId)
        next.set('team', String(opponent.teamId));
      else next.delete('team');
    } else next.delete('player');
    Object.entries(extra).forEach(([param, value]) =>
      value === null ? next.delete(param) : next.set(param, value),
    );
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
  const facing = selectedPlayer
    ? matchup.teams.find((team) => team.teamId !== selectedPlayer.teamId)
    : null;
  // The Defense tab reads the defense he faces, whichever the switch last showed.
  const showSide = (view) => {
    if (view === 'defense' && facing && facing.teamId !== defenseTeam.teamId)
      updateSetting('team', facing.teamId, initialTeam.teamId);
    setSideView(view);
  };
  const defenseSheet = (
    <>
      {/* A historical Defense Sheet is governed by its own Surface
          availability, so the generic legacy stats marker never suppresses
          it. The live journey keeps the gate it has always had. */}
      {!historical && matchup.freshness.stats.status === 'missing' ? (
        <section className="defense-sheet" aria-labelledby="defense-sheet-heading">
          <h2 id="defense-sheet-heading">What {defenseTeam.tricode} allows</h2>
          <p className="honest-empty">Defense Sheet unavailable because stats are missing.</p>
        </section>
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
          defenseSwitch={
            <DefenseSwitch
              matchup={matchup}
              defenseTeam={defenseTeam}
              onSelect={(teamId) => updateSetting('team', teamId, initialTeam.teamId)}
            />
          }
        />
      )}
    </>
  );
  const registerTrigger = (playerId, node) => {
    if (node) selectionTriggers.current.set(playerId, node);
    else selectionTriggers.current.delete(playerId);
  };
  return (
    <div className="matchup-detail">
      <header className="matchup-heading">
        <div>
          <Link
            to={withSeason(
              `/matchups?date=${getTodaySlateDate(new Date(matchup.game.scheduledAt))}`,
              evidence.linked,
            )}
          >
            ← Slate
          </Link>
          <h1
            className="matchup-title"
            aria-label={`${matchup.game.away.tricode} @ ${matchup.game.home.tricode}`}
          >
            <TeamBadge tricode={matchup.game.away.tricode} size="md" />
            <span aria-hidden="true">@</span>
            <TeamBadge tricode={matchup.game.home.tricode} size="md" />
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
      {/* An injury report nobody has is named in the summary sentence. */}
      {injuriesAvailable && <InjuryReport injuries={matchup.injuries} now={now} />}
      <section className="matchup-controls" aria-label="Market and window">
        <MarketControl
          markets={markets}
          market={market}
          onPick={pickMarket}
          label={historical ? 'Stat category' : 'Market'}
        />
        <div className="matchup-filters">
          <div className="seg-control" role="group" aria-label="Stat window">
            {windows.map((item) => (
              <button
                type="button"
                aria-pressed={windowKey === item.key}
                disabled={item.key === 'last15' && last15Blocked}
                title={
                  item.key === 'last15' && last15Blocked ? sectionReason(last15Section) : item.label
                }
                key={item.key}
                onClick={() => updateSetting('window', item.key, 'season')}
              >
                {item.key === 'last15' ? `L${item.label.replace('Last ', '')}` : item.label}
              </button>
            ))}
          </div>
          <div className="seg-control sigma-filter" role="group" aria-label="Deviation filter">
            <span className="seg-label" aria-hidden="true">
              Sheet
            </span>
            {DEVIATIONS.map((item) => (
              <button
                type="button"
                aria-pressed={deviation === item.value}
                aria-label={item.label}
                title={item.label}
                key={item.value}
                onClick={() => updateSetting('deviation', item.value, 1)}
              >
                {item.value === 0 ? 'All' : `${item.value}σ`}
              </button>
            ))}
          </div>
        </div>
      </section>
      <div className="matchup-grid">
        <div className="matchup-main">
          <PlayerRail
            players={allPlayers}
            teams={orderedTeams}
            side={side}
            onSide={(value) => updateSetting('side', value, 'both')}
            injuries={matchup.injuries}
            historical={historical}
            unavailableMessage={
              historical && !participantsAvailable ? sectionReason(sections.participants) : null
            }
            market={market}
            selectedId={selectedId}
            onSelect={(player) => updateSelectedPlayer(player)}
            registerTrigger={registerTrigger}
            headingRef={railHeading}
            season={season ?? matchup.asOfSeason ?? evidence.defaultSeason}
          />
        </div>
        <div className="matchup-side">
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
              historical={historical}
              season={season ?? matchup.asOfSeason ?? evidence.defaultSeason}
              renderLead={(stat, odds) => (
                <CardLead player={selectedPlayer} stat={stat} odds={odds} />
              )}
              onClose={() => updateSelectedPlayer(null)}
              view={sideView}
              onView={showSide}
              defense={sideView === 'defense' ? defenseSheet : null}
            />
          )}
          {/* On desktop the card stands in for the sheet while it is open. */}
          <div className={`matchup-sheet-slot${selectedPlayer ? ' is-covered' : ''}`}>
            {(!selectedPlayer || sideView === 'player') && defenseSheet}
          </div>
        </div>
      </div>
      {/* The capture's Lab reads the season this Matchup's evidence is for,
          as a link to it or as its default. */}
      <TargetCaptureModal
        capture={capture}
        hostSeason={{
          kind: evidence.linked ? 'linked' : 'default',
          season: matchup.seasonContext?.selectedSeason ?? matchup.asOfSeason ?? evidence.reads,
        }}
        onHide={() => setCapture(null)}
      />
    </div>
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
