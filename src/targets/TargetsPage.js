import { TargetConditionSummary, backtestMinutesNote } from './TargetConditions';
import { memo, useEffect, useMemo, useState } from 'react';
import { Modal } from 'react-bootstrap';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { getRequestErrorMessage } from '../gameLogsApi';
import { formatTip, getTodaySlateDate } from '../calendarDate';
import { useDefaultEvidenceSeason } from '../EvidenceSeason';
import { seasonOfDate } from '../gameSeason';
import { isSeasonRefusal } from '../servingSeason';
import { readRevisit } from '../revisitCache';
import TargetForm, { blankTargetDraft, targetToDraft } from './TargetForm';
import TargetLab from './TargetLab';
import TargetRecord from './TargetRecord';
import useStatPreferences from './useStatPreferences';
import { StatSaveStatus } from './StatPicker';
import { dietQualifiers, formatQualifierParts, formatObservedShare } from './targetCatalog';
import { fitStat, formatFitStat } from './TargetFits';
import { createTarget, fetchTargetBacktest, fetchTargetBacktests } from './targetsApi';
import TargetsSignedOut from './TargetsSignedOut';
import {
  BacktestSeasonLabel,
  LabSeasonProvider,
  backtestSeason,
  describeBacktestFailure,
} from './backtestSample';
import SampleTargets from './SampleTargets';
import { SeasonMinutesProvider, useResolvedTargets, useTargets } from './useTargets';
import '../SlatePage.css';
import './TargetsPage.css';
import ErrorMessage from '../feedback/ErrorMessage';
import HelpTip from '../help/HelpTip';

// A card only depends on its own Target, its own Backtest read and its own
// resolved entry; memoizing it keeps N-1 cards from re-rendering (and
// recomputing their TargetRecord) every time one Backtest settles.
const TargetCard = memo(function TargetCard({ target, entry, read, resolutionStatus }) {
  const game = entry?.game;
  const stats = useStatPreferences(target);
  const preferences = stats.preferences;
  const onPreferencesChange = stats.onChange;
  const columns = preferences?.columns ?? read?.backtest?.statColumns ?? [];
  const gradedBy = preferences?.gradedBy ?? columns[0];
  const stat = entry && fitStat(entry, gradedBy);
  const minutesNote = backtestMinutesNote(target);
  const editHref = `/targets/${target.id}`;
  return (
    <li>
      <article className="target-card" aria-label={target.title}>
        <div className="target-card-head">
          {entry ? (
            game ? (
              <Link className="target-game-chip" to={`/matchups/${game.gameId}`}>
                {game.away.tricode} @ {game.home.tricode} · {formatTip(game.scheduledAt)}
              </Link>
            ) : (
              <span className="target-card-today">no game today</span>
            )
          ) : (
            <span>
              {resolutionStatus === 'loading' || resolutionStatus === 'idle'
                ? 'Reading today’s activity…'
                : 'Today’s activity unavailable'}
            </span>
          )}
          <Link className="target-card-go" to={editHref}>
            View Details / Edit
          </Link>
        </div>
        <div className="target-card-criteria">
          <span className="target-card-opponent">{target.opponent}</span>
          <div className="target-card-qualifiers">
            {target.qualifiers.map((qualifier, index) => {
              const { label, value } = formatQualifierParts(qualifier);
              return (
                <span key={index}>
                  {label} <b>{value}</b>
                </span>
              );
            })}
            <TargetConditionSummary target={target} />
          </div>
          {target.note && <p className="target-card-note">{target.note}</p>}
        </div>
        {game && (
          <section aria-label="Playing tonight">
            <h3 className="target-section-heading">Playing tonight</h3>
            {entry.availability.status !== 'available' ? (
              <p className="target-empty">pool unavailable</p>
            ) : entry.players.length === 0 ? (
              <p className="target-empty">nobody meets every Qualifier</p>
            ) : (
              <ul className="target-fit-pills">
                {entry.players.map((player) => (
                  <li key={player.canonicalId} className={player.thin ? 'is-thin' : undefined}>
                    <b>{player.name}</b>
                    {player.position && (
                      <small className="target-player-position">{player.position}</small>
                    )}{' '}
                    ·{' '}
                    {[
                      ...player.shares.map(
                        (share, index) =>
                          `${formatQualifierParts(dietQualifiers(entry.target.qualifiers)[index]).label} ${formatObservedShare(share.share)}`,
                      ),
                      `${formatFitStat(stat.value(player))} ${stat.label}`,
                    ].join(' · ')}
                    {player.thin && <small> · thin evidence</small>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <section aria-label="Backtest">
          {/* A card reads the fits' season, or the backend's default when
              that is refused, so the label says which season it read. */}
          <p className="target-backtest-proxy">
            <BacktestSeasonLabel backtest={read?.status === 'ready' ? read.backtest : null} />
            {minutesNote && <span className="target-backtest-note"> · {minutesNote}</span>}
          </p>
          {read?.status === 'ready' ? (
            <>
              <TargetRecord
                backtest={read.backtest}
                columns={columns}
                gradedBy={gradedBy}
                onGrade={(column) => onPreferencesChange({ columns, gradedBy: column })}
                onPreferencesChange={onPreferencesChange}
              />
              <StatSaveStatus state={stats} />
            </>
          ) : (
            <p className="target-empty">
              <ErrorMessage message={read?.error || 'Reading the season…'} />
            </p>
          )}
        </section>
      </article>
    </li>
  );
});

// How many league-wide scans run in flight at once; a refusal does not
// strand later cards, whichever one it was.
export const BACKTEST_CONCURRENCY = 4;

const BACKTEST_FALLBACK_MESSAGE = 'Unable to read this Backtest.';

// A backend deployed before the batch route answers it with 404, or 405 where
// a neighbouring route owns the path.
const batchRouteAbsent = (error) => [404, 405].includes(error?.response?.status);

// Scans each queued Target through the single route, BACKTEST_CONCURRENCY at
// a time, settling each card as its own read lands.
const readQueue = async (queue, signal, settle, season) => {
  let next = 0;
  const worker = async () => {
    while (!signal.aborted && next < queue.length) {
      const target = queue[next];
      next += 1;
      try {
        const backtest = await fetchTargetBacktest({ id: target.id, signal, season }).catch(
          (error) => {
            if (!season || !isSeasonRefusal(error)) throw error;
            return fetchTargetBacktest({ id: target.id, signal });
          },
        );
        settle({ [target.id]: { status: 'ready', backtest } });
      } catch (error) {
        settle({
          [target.id]: {
            status: 'error',
            error: describeBacktestFailure(error, BACKTEST_FALLBACK_MESSAGE),
          },
        });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(BACKTEST_CONCURRENCY, queue.length) }, worker));
};

/*
 * One batch request returns every Backtest the backend already has cached;
 * each Target it marks uncached is then scanned through the single route,
 * queued as before. Without the batch route (404 or 405) every Target is
 * queued. Cards settle as their reads land.
 *
 * The combined result is one revisit entry, keyed by the listed Target ids and
 * fenced like every Target read: a revisit within the window makes no request
 * at all, a Target write busts it, and a read that spanned a write is never
 * kept. Only a list whose every card is ready is kept, so a failed card is
 * retried on the next visit, as a failed single read always was.
 */
const partialRead = () =>
  Object.assign(new Error('Some Backtests could not be read.'), {
    partial: true,
  });

const readListBacktests = async (targets, signal, settle, season) => {
  const reads = {};
  const record = (batch) => {
    Object.assign(reads, batch);
    settle(batch);
  };
  let queue = targets;
  try {
    const items = await fetchTargetBacktests({ signal, season });
    const byId = new Map(items.map(({ targetId, ...read }) => [String(targetId), read]));
    const missing = { status: 'error', error: BACKTEST_FALLBACK_MESSAGE };
    const settled = {};
    queue = [];
    for (const target of targets) {
      const read = byId.get(String(target.id)) || missing;
      if (read.status === 'uncached') queue.push(target);
      else settled[target.id] = read;
    }
    record(settled);
  } catch (error) {
    if (signal.aborted) throw error;
    // A season the backend refuses is read again as its default, as the fits are.
    if (season && isSeasonRefusal(error)) return readListBacktests(targets, signal, settle, null);
    if (!batchRouteAbsent(error)) {
      // Anything else is every card's failure, read the way one card's was.
      const failed = {
        status: 'error',
        error: describeBacktestFailure(error, BACKTEST_FALLBACK_MESSAGE),
      };
      record(Object.fromEntries(targets.map((target) => [target.id, failed])));
      throw partialRead();
    }
  }
  await readQueue(queue, signal, record, season);
  if (targets.some((target) => reads[target.id]?.status !== 'ready')) throw partialRead();
  return reads;
};

function useListBacktests(targets, enabled, userId, season) {
  const [reads, setReads] = useState({});
  useEffect(() => {
    if (!enabled) {
      setReads({});
      return undefined;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setReads({});
    if (targets.length === 0) return () => controller.abort();
    const settle = (batch) => {
      if (!signal.aborted) setReads((current) => ({ ...current, ...batch }));
    };
    readRevisit(
      'backtests',
      userId,
      [season, ...targets.map((target) => target.id)],
      () => readListBacktests(targets, signal, settle, season),
      { signal },
    ).then(
      (combined) => settle(combined),
      // Every card has already settled with what it could read.
      () => {},
    );
    return () => controller.abort();
  }, [targets, enabled, userId, season]);
  return reads;
}

function TargetsPageContent() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  /*
   * A revisit keeps the previous list on screen while it reloads, rather
   * than blanking the page for a read that will very likely say the same
   * thing it said a moment ago.
   */
  const { authLoading, isAuthenticated, status, targets, error } = useTargets({
    keepPrevious: true,
  });
  /*
   * What each Target is worth today, read for the current Slate Date. It is a
   * second read over the same list, so a day that will not resolve costs the
   * cards their counts and nothing else.
   */
  // Read for the Slate's own default Evidence season, so a fit's averages
  // agree with the Slate's for the same player (crf04/statsplus#427). The page
  // offers no season of its own, so the Lab's `?season=` never moves the
  // cards; a season the backend refuses falls back to its default rather than
  // costing the cards their fits.
  const evidence = useDefaultEvidenceSeason({ newestUpTo: seasonOfDate(getTodaySlateDate()) });
  const resolved = useResolvedTargets(undefined, {
    waiting: !evidence.ready,
    season: evidence.season,
    orDefault: true,
  });
  const entryByTargetId = useMemo(() => {
    const map = new Map();
    for (const entry of resolved.entries) map.set(entry.target.id, entry);
    return map;
  }, [resolved.entries]);
  // Each card's Backtest reads the fits' season, named even as the default.
  const reads = useListBacktests(
    targets,
    status === 'ready' && isAuthenticated && evidence.ready,
    currentUser?.uid,
    backtestSeason(evidence),
  );
  const [draft, setDraft] = useState(blankTargetDraft);
  const [draftPreferences, setDraftPreferences] = useState(null);
  const [composing, setComposing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  if (!authLoading && !isAuthenticated) {
    return <TargetsSignedOut />;
  }

  const resetComposer = () => {
    setComposing(false);
    setDraft(blankTargetDraft());
    setSaveError(null);
    setDraftPreferences(null);
  };

  // Keep dismissal aligned with the old Cancel action while a save is in flight.
  const dismissComposer = () => {
    if (saving) return;
    resetComposer();
  };

  /*
   * A saved draft becomes the record and opens on its own page, where the
   * evidence the Lab showed reads the same. A refused save keeps the draft
   * exactly as it was typed: a duplicate or a full account is one edit away
   * from a Target worth keeping, not a retype.
   */
  const save = async (request) => {
    setSaving(true);
    setSaveError(null);
    try {
      const target = await createTarget({
        ...request,
        ...(draftPreferences ? { statPreferences: draftPreferences } : {}),
      });
      resetComposer();
      navigate(`/targets/${target.id}`);
    } catch (requestError) {
      setSaveError(
        getRequestErrorMessage(requestError, 'Unable to save this Target. Please try again.'),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="slate-page targets-page">
      <section className="slate-heading">
        <div className="slate-title">
          <p className="eyebrow">
            Targets
            <HelpTip tip="targets" />
          </p>
          <p className="targets-active">
            {resolved.status === 'ready'
              ? (() => {
                  const count = resolved.entries.filter((entry) => entry.game).length;
                  return count
                    ? `${count} ${count === 1 ? 'Target' : 'Targets'} active today`
                    : 'No Targets active today';
                })()
              : resolved.status === 'error'
                ? 'Today’s activity unavailable'
                : 'Reading today’s activity…'}
          </p>
        </div>
        <button className="target-new-button" type="button" onClick={() => setComposing(true)}>
          + New Target
        </button>
      </section>

      <Modal
        show={composing}
        onHide={dismissComposer}
        centered
        scrollable
        backdrop="static"
        className="target-dialog-layer"
        dialogClassName="target-new-dialog target-compose-dialog"
        contentClassName="target-new-modal"
        backdropClassName="target-dialog-backdrop"
        aria-labelledby="new-target-heading"
      >
        <Modal.Header closeButton closeVariant="white">
          <Modal.Title as="h2" className="h5 mb-0" id="new-target-heading">
            New Target
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <LabSeasonProvider>
            <div className="target-compose-layout">
              <div className="target-compose-form">
                <TargetForm
                  draft={draft}
                  busy={saving}
                  onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
                  onSubmit={save}
                  onCancel={dismissComposer}
                />
                {saveError && (
                  <p className="target-error" role="alert">
                    <ErrorMessage message={saveError} />
                  </p>
                )}
              </div>
              <TargetLab
                draft={draft}
                preferences={draftPreferences}
                onPreferencesChange={setDraftPreferences}
              />
            </div>
          </LabSeasonProvider>
        </Modal.Body>
      </Modal>

      {status === 'loading' && <p role="status">Loading your Targets…</p>}
      {status === 'error' && (
        <p role="alert">
          <ErrorMessage message={error} />
        </p>
      )}
      {/* A revisit keeps the previous list mounted, kept-previous targets and
       * all, while it reloads in the background rather than blanking the
       * page for a read that is very likely to say the same thing again. */}
      {(status === 'ready' || targets.length > 0) &&
        (targets.length === 0 ? (
          <>
            <div className="empty-slate">
              <h2>No Targets yet.</h2>
              <p>Choose + New Target or start with a sample below.</p>
            </div>
            <SampleTargets
              key={currentUser?.uid}
              evidence={evidence}
              onAdd={(target, preferences) => {
                setDraft(targetToDraft(target));
                setDraftPreferences(preferences);
                setSaveError(null);
                setComposing(true);
              }}
            />
          </>
        ) : (
          <ul className="target-grid">
            {targets.map((target) => (
              <TargetCard
                key={target.id}
                target={target}
                read={reads[target.id]}
                resolutionStatus={resolved.status}
                entry={entryByTargetId.get(target.id) || null}
              />
            ))}
          </ul>
        ))}
    </main>
  );
}

export default function TargetsPage() {
  return (
    <SeasonMinutesProvider>
      <TargetsPageContent />
    </SeasonMinutesProvider>
  );
}
