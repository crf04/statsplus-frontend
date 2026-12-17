// The slate's frame: one header (date, season, Targets, a freshness dot), the
// states around the board, tip-time grouping, and a game's Targets folded to
// one line.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import LoginButton from '../../components/Auth/LoginButton';
import { EvidenceSeasonBar, SeasonRefusal } from '../../EvidenceSeason';
import { formatCalendarDate, formatTip, shiftCalendarDate } from '../../calendarDate';
import { getSurfaceFreshnessPresentation } from '../../slateStatus';
import { formatAge } from '../../freshness';
import { SlateGameTargets } from '../../targets/TargetFits';
import ErrorMessage from '../../feedback/ErrorMessage';
import '../../SlatePage.css';
import './Slate.css';

export const groupByTip = (games) =>
  [...games]
    .sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt))
    .reduce((groups, game) => {
      const tip = formatTip(game.scheduledAt);
      const current = groups.at(-1);
      if (current?.tip === tip) current.games.push(game);
      else groups.push({ tip, games: [game] });
      return groups;
    }, []);

// Only a state other than plainly scheduled earns a badge.
export const statusBadge = (game) => {
  const fallbackLabels = { scheduled: 'Scheduled', postponed: 'Postponed', final: 'Final' };
  const label = game.statusLabel || fallbackLabels[game.status];
  if (game.status === 'scheduled' && label === fallbackLabels.scheduled) return null;
  return { label, tone: game.status === 'postponed' ? 'blocked' : 'muted' };
};

export function GameBadges({ game }) {
  const status = statusBadge(game);
  return (
    <>
      {status && <span className={`slate-badge is-${status.tone}`}>{status.label}</span>}
      {game.classification && <span className="slate-badge is-event">{game.classification}</span>}
      {game.preseason && <span className="slate-badge is-event">Preseason</span>}
    </>
  );
}

const shortDate = (date) =>
  new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));

// ← Wed, Dec 16 →; the date itself opens the picker. "Today" only off today.
function DateNav({ slateDate, todaySlateDate, navigate }) {
  const input = useRef(null);
  return (
    <div className="ms-date">
      <button
        type="button"
        className="ms-date-step"
        aria-label="Previous date"
        disabled={!slateDate}
        onClick={() => navigate(shiftCalendarDate(slateDate, -1))}
      >
        ←
      </button>
      <h1 className="ms-date-label">
        <button
          type="button"
          title={slateDate ? formatCalendarDate(slateDate) : undefined}
          onClick={() => input.current?.showPicker?.()}
        >
          {slateDate ? shortDate(slateDate) : 'Invalid date'}
        </button>
      </h1>
      <input
        ref={input}
        className="ms-date-input"
        type="date"
        aria-label="Slate date"
        tabIndex={-1}
        value={slateDate || ''}
        onChange={(event) => navigate(event.target.value || todaySlateDate)}
      />
      <button
        type="button"
        className="ms-date-step"
        aria-label="Next date"
        disabled={!slateDate}
        onClick={() => navigate(shiftCalendarDate(slateDate, 1))}
      >
        →
      </button>
      {slateDate !== todaySlateDate && (
        <button type="button" className="ms-today" onClick={() => navigate(todaySlateDate)}>
          Today
        </button>
      )}
    </div>
  );
}

// The season sits behind a chip; the full picker opens beneath it.
function SeasonChip({ evidence }) {
  const [open, setOpen] = useState(false);
  if (!evidence.choices && !evidence.fallbackFrom) return null;
  return (
    <span className="ms-pop-anchor">
      <button
        type="button"
        className="ms-chip"
        aria-expanded={open}
        aria-label={`Evidence season ${evidence.season ?? ''}`}
        onClick={() => setOpen((value) => !value)}
      >
        {evidence.season ?? 'Season'} <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="ms-pop">
          <EvidenceSeasonBar evidence={evidence} />
        </div>
      )}
    </span>
  );
}

const surfaceText = (name, surface, presentation, now) => {
  const age = surface.retrievedAt ? ` — as of ${formatAge(surface.retrievedAt, now)}` : '';
  const note = presentation.thresholdNote ? ` (${presentation.thresholdNote})` : '';
  return `${name} is ${presentation.status}${age}${note}`;
};

// Today's freshness line, reduced to a dot: its colour is the summary, the
// tooltip names it, and a tap lists every surface's age.
function FreshDot({ freshness, now, poolPresentation, poolMessage }) {
  const [open, setOpen] = useState(false);
  const surfaces = [
    {
      name: 'Schedule',
      surface: freshness.schedule,
      presentation: getSurfaceFreshnessPresentation(freshness.schedule, 'schedule', now),
    },
    {
      name: 'Player pool',
      surface: freshness.pool,
      presentation:
        poolPresentation || getSurfaceFreshnessPresentation(freshness.pool, 'pool', now),
    },
    ...freshness.pool.providers.map((provider) => ({
      name: `${provider.name} pool`,
      surface: provider,
      presentation: getSurfaceFreshnessPresentation(provider, 'pool', now),
    })),
  ];
  const notable = surfaces.filter(({ name, presentation }) =>
    name === 'Player pool' ? presentation.status !== 'fresh' : presentation.warning,
  );
  const warning = notable.some(({ presentation }) => presentation.warning);
  const summary = notable.length
    ? notable.map(({ name, presentation }) => `${name} ${presentation.status}`).join(' · ')
    : 'All data fresh';
  return (
    <span className="ms-pop-anchor">
      <button
        type="button"
        className={`ms-dot${warning ? ' is-warning' : ''}`}
        title={summary}
        aria-label={`Data freshness: ${summary}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <i aria-hidden="true" />
      </button>
      {open && (
        <div className="ms-pop ms-fresh" role="group" aria-label="Data freshness">
          <p>{poolMessage}</p>
          {surfaces.map(({ name, surface, presentation }) => (
            <span key={name} className={presentation.warning ? 'freshness-warning' : undefined}>
              {surfaceText(name, surface, presentation, now)}
            </span>
          ))}
        </div>
      )}
    </span>
  );
}

function Header({ data }) {
  const { state, resolvedTargets, liveEntries } = data;
  return (
    <header className="ms-head">
      <DateNav
        slateDate={data.slateDate}
        todaySlateDate={data.todaySlateDate}
        navigate={data.navigate}
      />
      <div className="ms-meta">
        <SeasonChip evidence={data.evidence} />
        {resolvedTargets.status === 'ready' && (
          <Link className="ms-targets-link" to="/targets">
            {liveEntries.length} {liveEntries.length === 1 ? 'Target' : 'Targets'}
          </Link>
        )}
        {resolvedTargets.status === 'error' && (
          <Link className="ms-targets-link is-unavailable" to="/targets">
            Targets unavailable
          </Link>
        )}
        {state.status === 'ready' && (
          <FreshDot
            freshness={state.slate.freshness}
            now={data.now}
            poolPresentation={data.poolPresentation}
            poolMessage={data.poolMessage}
          />
        )}
      </div>
    </header>
  );
}

/*
 * Everything around the board, as today: signed out, loading, refusals,
 * errors, an empty day with jumps to its neighbours, and the trailing note.
 */
export function SlateShell({ data, children }) {
  const { state, evidence } = data;
  if (!data.authLoading && !data.isAuthenticated) {
    return (
      <main className="slate-page signed-out-slate">
        <h1>Sign in to view the slate</h1>
        <p>A free account unlocks schedule and player-pool data. Sign up with Google to open it.</p>
        <LoginButton size="sm" label="Sign up free" />
      </main>
    );
  }
  return (
    <main className="slate-page matchups-slate">
      <Header data={data} />
      {!data.slateDate && <p>Requested date “{data.requestedDate}” is invalid.</p>}
      {state.status === 'loading' && <p role="status">Loading slate…</p>}
      {state.status === 'error' &&
        (state.refusal ? (
          <SeasonRefusal
            selectedSeason={state.refusal.selectedSeason ?? data.season}
            gameSeason={state.refusal.gameSeason}
            defaultSeason={evidence.defaultSeason}
            onShowDefault={() => evidence.choose(evidence.defaultSeason)}
          />
        ) : (
          <p role="alert">
            <ErrorMessage message={state.error} />
          </p>
        ))}
      {state.status === 'ready' &&
        (state.slate.games.length === 0 ? (
          <div className="empty-slate">
            <h2>No games on this slate.</h2>
            <div className="empty-slate-jumps">
              {state.slate.previousGameDate && (
                <button type="button" onClick={() => data.navigate(state.slate.previousGameDate)}>
                  Previous game day <span>{formatCalendarDate(state.slate.previousGameDate)}</span>
                </button>
              )}
              {state.slate.nextGameDate && (
                <button type="button" onClick={() => data.navigate(state.slate.nextGameDate)}>
                  Next game day <span>{formatCalendarDate(state.slate.nextGameDate)}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {children(state.slate.games)}
            {data.note && (
              <p className="slate-trailing-note" role="note">
                {data.note}
              </p>
            )}
          </>
        ))}
    </main>
  );
}

export const entriesFor = (data, game) =>
  data.liveEntries.filter((entry) => entry.game.gameId === game.gameId);

// Distinct players across a game's available Targets.
export const fitCount = (entries) =>
  new Set(
    entries
      .filter((entry) => entry.availability.status === 'available')
      .flatMap((entry) => entry.players.map((player) => player.canonicalId)),
  ).size;

// "3 Targets · 10 players fit".
export function TargetsToggle({ entries, open, onToggle, panelId }) {
  const players = fitCount(entries);
  return (
    <button
      type="button"
      className="ms-fold"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
    >
      <span>
        {entries.length} {entries.length === 1 ? 'Target' : 'Targets'}
        <span className="ms-fold-sep"> · </span>
        {players} {players === 1 ? 'player fits' : 'players fit'}
      </span>
      <span className="ms-fold-chev" aria-hidden="true">
        {open ? '▴' : '▾'}
      </span>
    </button>
  );
}

export function TargetsPanel({ entries, backtests, panelId }) {
  return (
    <div className="ms-fold-panel" id={panelId}>
      <SlateGameTargets entries={entries} backtests={backtests} />
    </div>
  );
}
