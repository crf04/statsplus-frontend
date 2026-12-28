import { useEffect, useMemo, useRef, useState } from 'react';
import { bookName, categoryLabel, orderCategories } from './displayConfig';
import { staleLabel } from './linePrices';
import ErrorMessage from '../feedback/ErrorMessage';
import HelpTip from '../help/HelpTip';
import { MarketReading, ScorePill, tone } from '../profileMatchup/ProfileMatchupCard';
import { readMatchup, scoreText } from '../profileMatchup/matchupReading';
import TeamBadge from './TeamBadge';
import GameLogBars from './GameLogBars';
import { quoteFor } from './quote';
import { useBetLinks } from '../betLinks';
import PositionTiles, { positionRows } from '../positionDefense/PositionTiles';

const RESPONSE_WINDOWS = { season: 'season', last15: 'last_15' };

const formatDelta = (value) => `${value > 0 ? '+' : ''}${value.toFixed(3)}`;
const signClass = (value) => {
  if (value > 0) return 'delta-up';
  if (value < 0) return 'delta-down';
  return 'delta-flat';
};

const formatPrice = (price) => (price === null ? '—' : price > 0 ? `+${price}` : `${price}`);
const asOfTime = (stamp) => {
  const when = new Date(stamp);
  if (Number.isNaN(when.getTime())) return null;
  return when.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
};

// Every app and market that numbers the stat, then every sportsbook quoting
// it: the rail shows one line, so this is where the others are read.
const APP_ORDER = ['prizepicks', 'underdog', 'dabble', 'novig', 'kalshi', 'polymarket'];
const SOURCES = [
  { source: 'app', label: 'Apps' },
  { source: 'book', label: 'Sportsbooks' },
];

export const lineRows = (player, market) => [
  ...Object.keys(player.lines ?? {})
    .filter((provider) => typeof player.lines[provider]?.[market] === 'number')
    .sort((a, b) => {
      const rank = (provider) =>
        APP_ORDER.includes(provider) ? APP_ORDER.indexOf(provider) : APP_ORDER.length;
      return rank(a) - rank(b) || a.localeCompare(b);
    })
    .map((provider) => ({
      source: 'app',
      name: provider,
      line: player.lines[provider][market],
      over: player.linePrices?.[provider]?.[market]?.over ?? null,
      under: player.linePrices?.[provider]?.[market]?.under ?? null,
    })),
  ...(player.bookLines?.[market]?.books ?? []).map((entry) => ({
    source: 'book',
    name: entry.book,
    line: entry.line,
    over: entry.over,
    under: entry.under,
    stale: entry.stale ? staleLabel(entry.updatedAt) : null,
  })),
];

// The line most sources post (a tie goes to the headline line), and the
// highest Over and Under on it. Other lines and stale quotes are never "best".
export const bestOnLine = (rows, headline) => {
  const counts = new Map();
  for (const row of rows)
    if (Number.isFinite(row.line)) counts.set(row.line, (counts.get(row.line) ?? 0) + 1);
  let line = null;
  for (const [value, count] of counts) {
    const lead = line === null ? 0 : counts.get(line);
    if (count > lead || (count === lead && value === headline)) line = value;
  }
  const eligible = rows.filter((row) => row.line === line && !row.stale);
  const top = (side) => {
    const prices = eligible.map((row) => row[side]).filter((price) => price !== null);
    return prices.length ? Math.max(...prices) : null;
  };
  return { line, over: top('over'), under: top('under') };
};

// Every source's line and prices, BestBook style, opened from the lead.
function OddsTable({ id, market, rows, best, asOf, closing, linkFor }) {
  const books = rows.filter((row) => row.source === 'book').length;
  const time = asOfTime(asOf);
  const price = (row, side) => {
    const isBest =
      row.line === best.line && !row.stale && row[side] !== null && row[side] === best[side];
    const slip =
      row.source === 'app' && row[side] !== null && linkFor(market, row.name, row.line)?.[side];
    return (
      <td className={isBest ? 'odds-best' : undefined}>
        {slip ? (
          <a
            className="odds-slip"
            href={slip}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${side === 'over' ? 'Over' : 'Under'} ${row.line} at ${bookName(row.name)}`}
          >
            {formatPrice(row[side])}
          </a>
        ) : (
          formatPrice(row[side])
        )}
        {isBest && <span className="visually-hidden"> best {side}</span>}
      </td>
    );
  };
  return (
    <div className="odds-panel" id={id}>
      <table aria-label={`${market} odds by source`} className="odds-table">
        <thead>
          <tr>
            <th scope="col">Book</th>
            <th scope="col">Line</th>
            <th scope="col">Over</th>
            <th scope="col">Under</th>
          </tr>
        </thead>
        {SOURCES.map(({ source, label }) => {
          const group = rows.filter((row) => row.source === source);
          if (group.length === 0) return null;
          return (
            <tbody key={source}>
              <tr className="odds-group">
                <th scope="colgroup" colSpan={4}>
                  {label}
                </th>
              </tr>
              {group.map((row) => (
                <tr key={`${source}:${row.name}`} className={row.stale ? 'odds-stale' : undefined}>
                  <th scope="row">
                    {bookName(row.name)}
                    {row.stale && <small> {row.stale}</small>}
                  </th>
                  <td>
                    {row.line === best.line ? (
                      row.line
                    ) : (
                      <span
                        className="odds-other-line"
                        title="A different line: its prices are not compared"
                      >
                        {row.line}
                        <span className="visually-hidden"> (different line)</span>
                      </span>
                    )}
                  </td>
                  {price(row, 'over')}
                  {price(row, 'under')}
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
      <div className="odds-foot">
        {/* The stamp dates the sportsbook quotes, so apps alone carry none. */}
        {books > 0 && (closing || time) && (
          <small>{closing ? 'Closing prices' : `As of ${time}`}</small>
        )}
      </div>
    </div>
  );
}

function Sparkline({ values }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const points = values
    .map((value, index) => `${(index / (values.length - 1)) * 60},${18 - (value / max) * 16}`)
    .join(' ');
  return (
    <svg className="selection-strip-sparkline" viewBox="0 0 60 18" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

// The strip's choices are the DFS categories, any category only sportsbooks
// quote, and any market the Matchup scores with no line (statsplus#457). The
// sportsbook extras feed the lines table alone: they are not DFS
// provenance and are never Target candidates.
const statChoices = (statCategories, bookLines = {}, scores = {}) =>
  orderCategories([
    ...new Set([
      ...statCategories,
      ...Object.keys(bookLines).filter((m) => bookLines[m].books.length),
      ...Object.keys(scores),
    ]),
  ]);

function StripScore({ id, market, windowName }) {
  if (market?.score == null) {
    return (
      <small className="selection-strip-score" id={id}>
        <span aria-hidden="true">—</span>
        <span className="visually-hidden">No {windowName} Matchup Score</span>
      </small>
    );
  }
  return (
    <small className={`selection-strip-score ${tone(market.score)}`} id={id}>
      {scoreText(market.score)}
      <span className="visually-hidden"> {windowName} Matchup Score</span>
    </small>
  );
}

// The stat selector: a completed game's box score, or an upcoming one's posted
// lines, with each market's Matchup Score. The MIN tile is not a choice.
function StatStrip({ player, categories, reading, windowName, activeStat, onPick }) {
  const line = player.focalGameLine;
  const minutes = player.last10Minutes;
  const minutesAverage = minutes.length
    ? minutes.reduce((sum, value) => sum + value, 0) / minutes.length
    : null;
  return (
    <div className="selection-strip" role="group" aria-label="Selection log stat">
      <div className="selection-strip-tile selection-strip-minutes">
        <span>MIN</span>
        <b>
          {line
            ? line.minutes.toFixed(1)
            : minutesAverage === null
              ? '—'
              : minutesAverage.toFixed(1)}
          {!line && <Sparkline values={minutes} />}
        </b>
      </div>
      {categories.map((category) => {
        return (
          <button
            type="button"
            key={category}
            className="selection-strip-tile"
            aria-label={categoryLabel(category)}
            aria-describedby={`selection-strip-${category} selection-strip-score-${category}`}
            aria-pressed={activeStat === category}
            onClick={() => onPick(category)}
          >
            <span aria-hidden="true">{category}</span>
            {line ? (
              <b id={`selection-strip-${category}`}>{line.stats[category]?.toFixed(1) ?? '—'}</b>
            ) : (
              // The market’s line, never the books that post it.
              <b className="strip-line" id={`selection-strip-${category}`}>
                {quoteFor(player, category)?.line ?? '—'}
              </b>
            )}
            <StripScore
              id={`selection-strip-score-${category}`}
              market={reading.markets[category]}
              windowName={windowName}
            />
          </button>
        );
      })}
    </div>
  );
}

// Games vs this opponent as one line; the games themselves fold beneath it.
// Beside the position tiles on a desktop there is room for the games, so they
// start open there.
function OpponentLog({ table, market, excludesFocalGame, startOpen }) {
  const games = table.rows.filter((row) => !row.average);
  const details = useRef(null);
  useEffect(() => {
    if (startOpen && details.current && window.matchMedia?.('(min-width: 821px)').matches)
      details.current.open = true;
  }, [startOpen, table]);
  const average = table.rows.find((row) => row.average);
  if (games.length === 0) {
    return <p className="h2h-line">No games vs this opponent yet.</p>;
  }
  const opponent = games[0].matchup.replace(/^.*(?:vs\.|@)\s*/, '');
  return (
    <details className="h2h-games" ref={details}>
      <summary className="h2h-line">
        <span>
          vs <b className="tricode">{opponent}</b> · {games.length}{' '}
          {games.length === 1 ? 'game' : 'games'}
          {excludesFocalGame ? ' before this one' : ''}
        </span>
        {average && (
          <span>
            <b>{average.stats[market].toFixed(1)}</b> {market} in {average.minutes.toFixed(1)} min
            <span className={signClass(average.deltas[market])}>
              {' '}
              {formatDelta(average.deltas[market])}/min
            </span>
          </span>
        )}
        {table.thin && (
          <span className="thin-flag" title="Thin sample: interpret cautiously">
            thin
          </span>
        )}
      </summary>
      <table className="h2h-table" aria-label={`${market} games vs ${opponent}`}>
        <thead>
          <tr>
            <th scope="col">Game</th>
            <th scope="col">MIN</th>
            <th scope="col">{market}</th>
            <th scope="col">±/MIN</th>
          </tr>
        </thead>
        <tbody>
          {games.map((row) => (
            <tr key={row.date}>
              <th scope="row">{row.date}</th>
              <td>{row.minutes.toFixed(1)}</td>
              <td>{row.stats[market].toFixed(1)}</td>
              <td className={signClass(row.deltas[market])}>{formatDelta(row.deltas[market])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

const FOCUS_STOPS = 'a[href], button, input, select, textarea, summary, [tabindex]';

export default function SelectionCard({
  player,
  game,
  selection,
  status,
  error,
  windowKey,
  windowName,
  season,
  response,
  sheetMarket,
  historical,
  renderLead,
  onClose,
  view,
  onView,
  defense,
  positionDefense,
}) {
  const heading = useRef(null);
  const card = useRef(null);
  const scrim = useRef(null);
  const previousPlayerId = useRef(player.id);
  const previousSheetMarket = useRef(sheetMarket);
  const categories = orderCategories(player.statCategories);
  const stats = useMemo(
    () => statChoices(player.statCategories, player.bookLines, player.scores),
    [player.statCategories, player.bookLines, player.scores],
  );
  const opponent = player.teamId === game.home.teamId ? game.away.tricode : game.home.tricode;
  const reading = useMemo(
    () =>
      readMatchup(response, opponent, {
        playerId: player.id,
        window: RESPONSE_WINDOWS[windowKey],
      }),
    [response, opponent, player.id, windowKey],
  );
  const [activeStat, setActiveStat] = useState(
    stats.includes(sheetMarket) ? sheetMarket : stats[0],
  );
  useEffect(() => {
    const playerChanged = previousPlayerId.current !== player.id;
    const sheetMarketChanged = previousSheetMarket.current !== sheetMarket;
    setActiveStat((current) => {
      if (playerChanged) {
        return stats.includes(sheetMarket) ? sheetMarket : stats[0];
      }
      if (sheetMarketChanged && sheetMarket !== 'All' && stats.includes(sheetMarket)) {
        return sheetMarket;
      }
      return stats.includes(current) ? current : stats[0];
    });
    previousPlayerId.current = player.id;
    previousSheetMarket.current = sheetMarket;
  }, [player.id, stats, sheetMarket]);
  const rows = orderCategories(Object.keys(player.scores)).map((market) => ({
    market,
    score: player.scores[market][windowKey],
  }));
  const line = player.focalGameLine;
  const lines = lineRows(player, activeStat);
  const tiles = positionRows(positionDefense, opponent, activeStat, player.id);
  const best = bestOnLine(lines, quoteFor(player, activeStat)?.line ?? null);
  // The odds table stays open or closed across stats while this player's card is open.
  const [oddsOpen, setOddsOpen] = useState(false);
  useEffect(() => setOddsOpen(false), [player.id]);
  const linkFor = useBetLinks(
    game.gameId,
    player.id,
    oddsOpen && !line && !historical && !player.bookLines?.[activeStat]?.closing,
  );
  // The card opens with focus on his tab; Escape closes it.
  useEffect(() => {
    heading.current?.focus();
  }, [player.id]);
  const tabs = [
    {
      key: 'player',
      id: 'card-tab-player',
      label: <span id="selection-heading">{player.name}</span>,
    },
    {
      key: 'defense',
      id: 'card-tab-defense',
      label: (
        <>
          <TeamBadge tricode={opponent} size="sm" />
          <span>defense</span>
        </>
      ),
      ariaLabel: `${opponent} defense`,
    },
  ];
  // Left and right move between the two tabs, as a tab list does.
  const onTabKey = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = view === 'player' ? 'defense' : 'player';
    const target = event.key === 'Home' ? 'player' : event.key === 'End' ? 'defense' : next;
    onView?.(target);
    event.currentTarget.parentElement.querySelector(`[data-tab="${target}"]`)?.focus();
  };
  // Escape closes the top layer. A dialog raised over the card, such as the
  // Target capture, holds focus and closes itself, so the card leaves it be.
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      const layer =
        event.target instanceof Element ? event.target.closest('[role="dialog"]') : null;
      if (layer && layer !== card.current) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  // While the phone's scrim shows, the sheet is modal: assistive technology
  // and pointers reach only the card and dialogs raised over it, such as the
  // Target capture. On a desktop the card is a panel beside the page.
  const [modal, setModal] = useState(false);
  useEffect(() => {
    const measure = () => setModal(getComputedStyle(scrim.current).display !== 'none');
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  useEffect(() => {
    if (!modal) return undefined;
    const behind = [];
    for (let node = card.current; node.parentElement && node !== document.body;) {
      for (const sibling of node.parentElement.children) {
        if (
          sibling === node ||
          sibling === scrim.current ||
          sibling.hasAttribute('inert') ||
          sibling.matches('script, [role="dialog"], .target-dialog-layer, .modal-backdrop') ||
          sibling.querySelector('[role="dialog"]')
        )
          continue;
        sibling.setAttribute('inert', '');
        behind.push(sibling);
      }
      node = node.parentElement;
    }
    return () => behind.forEach((node) => node.removeAttribute('inert'));
  }, [modal]);
  // The phone's sheet dims the page behind it, so there Tab wraps inside the
  // card. On a desktop the card is a panel beside the page and Tab moves on.
  const containTab = (event) => {
    if (event.key !== 'Tab' || getComputedStyle(scrim.current).display === 'none') return;
    const stops = [...card.current.querySelectorAll(FOCUS_STOPS)].filter(
      (node) => node.tabIndex >= 0 && !node.disabled && (node.checkVisibility?.() ?? true),
    );
    const edge = event.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? stops.at(-1) : stops[0]).focus();
  };
  return (
    <>
      {/* The phone's bottom sheet dims the page behind it; a tap there closes it. */}
      <div className="card-scrim" aria-hidden="true" onClick={onClose} ref={scrim} />
      <aside
        id="matchup-selection-card"
        className="selection-card player-card"
        role="dialog"
        aria-modal={modal || undefined}
        aria-labelledby="selection-heading"
        ref={card}
        onKeyDown={containTab}
      >
        <div className="selection-card-heading card-tabs-head">
          <div className="card-tabs" role="tablist" aria-label="Player or defense">
            {tabs.map((tab) => (
              <button
                type="button"
                role="tab"
                key={tab.key}
                id={tab.id}
                data-tab={tab.key}
                ref={tab.key === 'player' ? heading : undefined}
                aria-label={tab.ariaLabel}
                aria-selected={view === tab.key}
                aria-controls={`card-panel-${tab.key}`}
                tabIndex={view === tab.key ? 0 : -1}
                onClick={() => onView?.(tab.key)}
                onKeyDown={onTabKey}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="selection-close"
            aria-label="Close player, back to the Defense Sheet"
            title="Close (Esc)"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {view === 'defense' ? (
          <div
            className="card-panel card-panel-defense"
            role="tabpanel"
            id="card-panel-defense"
            aria-labelledby="card-tab-defense"
          >
            {defense}
          </div>
        ) : (
          <div
            className="card-panel"
            role="tabpanel"
            id="card-panel-player"
            aria-labelledby="card-tab-player"
          >
            <div className="card-lead">
              <span className="selection-score-pill">
                <ScorePill
                  market={reading.markets[activeStat]}
                  title={`${activeStat} ${windowName} Matchup Score`}
                />
                <HelpTip tip="matchupScore" />
              </span>
              {line && <span className="card-date">{line.gameDate}</span>}
              {!line &&
                renderLead?.(activeStat, {
                  open: oddsOpen,
                  count: lines.length,
                  controls: 'odds-table',
                  onToggle: () => setOddsOpen((open) => !open),
                })}
            </div>
            {!line && oddsOpen && lines.length > 0 && (
              <OddsTable
                id="odds-table"
                market={activeStat}
                rows={lines}
                best={best}
                asOf={player.bookLines?.[activeStat]?.asOf}
                closing={player.bookLines?.[activeStat]?.closing}
                linkFor={linkFor}
              />
            )}
            <div className="selection-card-body">
              <StatStrip
                player={player}
                categories={stats}
                reading={reading}
                windowName={windowName}
                activeStat={activeStat}
                onPick={setActiveStat}
              />
              {!line && (
                <GameLogBars
                  playerName={player.name}
                  season={season}
                  stat={activeStat}
                  line={quoteFor(player, activeStat)?.line ?? null}
                />
              )}
              <div className={`h2h-row${tiles.length ? ' has-tiles' : ''}`}>
                <section
                  className="selection-panel selection-panel-log h2h"
                  aria-label="Games vs this opponent"
                >
                  <h3>Head to head</h3>
                  {status === 'loading' && <p role="status">Loading selection logs…</p>}
                  {status === 'error' && (
                    <p role="alert">
                      <ErrorMessage message={error} />
                    </p>
                  )}
                  {status === 'ready' && !categories.includes(activeStat) && (
                    <p className="honest-empty">
                      Games vs this opponent covers the markets with a line in CourtAI’s books, so
                      it has no {activeStat} log.
                    </p>
                  )}
                  {status === 'ready' && categories.includes(activeStat) && (
                    <OpponentLog
                      table={selection.h2h}
                      market={activeStat}
                      excludesFocalGame={Boolean(selection.experience?.samples.excludesFocalGame)}
                      startOpen={tiles.length > 0}
                    />
                  )}
                </section>
                <PositionTiles
                  rows={tiles}
                  team={opponent}
                  stat={activeStat}
                  title={`${opponent} by position`}
                  subtitle={windowKey === 'season' ? undefined : 'Season'}
                  className="selection-panel"
                />
              </div>
              <section className="selection-panel selection-panel-score" aria-label="Matchup Score">
                <div className="pmc">
                  <MarketReading reading={reading} name={activeStat} windowName={windowName} />
                </div>
              </section>
              {rows
                .filter(
                  ({ score }) => Object.keys(score.components).length === 0 && score.blend === null,
                )
                .map(({ market }) => (
                  <p className="honest-empty" key={`degraded-${market}`}>
                    No score components were computable for {market} in {windowName}.
                  </p>
                ))}
              {/* Component evidence can survive a score the contract could not
            complete, so the card names what that score was missing. */}
              {rows
                .filter(({ score }) => score.blend === null && score.missingInputs.length > 0)
                .map(({ market, score }) => (
                  <p className="honest-empty" key={`withheld-${market}`}>
                    {market} Matchup Score unavailable in {windowName}: missing{' '}
                    {score.missingInputs.join(', ')}.
                  </p>
                ))}
              {historical && (
                <p className="honest-empty">Matchup Scores reflect completed-season context.</p>
              )}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
