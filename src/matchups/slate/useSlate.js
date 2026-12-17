// The slate's state: the date in the URL (a missing one opens the day the
// backend names), the Evidence season, the day's Targets and their backtests,
// and the freshness the header reports.
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { fetchSlate } from '../../slateApi';
import { isSeasonRefusal, trailingNote } from '../../servingSeason';
import { SEASON_PARAM, useEvidenceSeason, withSeason } from '../../EvidenceSeason';
import { getRequestErrorMessage, isRequestCancelled } from '../../gameLogsApi';
import { getTodaySlateDate, parseCalendarDate } from '../../calendarDate';
import { seasonOfDate } from '../../gameSeason';
import { getStatusPresentation, getSurfaceFreshnessPresentation } from '../../slateStatus';
import { useMinuteNow } from '../../freshness';
import { useResolvedTargets, useTargetBacktests } from '../../targets/useTargets';
import { backtestSeason } from '../../targets/backtestSample';

export default function useSlate() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const replaceTo = useNavigate();
  const todaySlateDate = getTodaySlateDate();
  const explicitDate = searchParams.get('date');
  const requestedDate = explicitDate ?? todaySlateDate;
  // The Slate read with no date names the day itself (crf04/statsplus#242);
  // when it fell back, the day is kept here until the URL carries it.
  const resolvedFallback = useRef(null);
  const parsedRequestedDate = parseCalendarDate(requestedDate);
  const invalidRequestedDate = requestedDate !== null && !parsedRequestedDate;
  const [state, setState] = useState({ status: 'idle', slate: null, error: null });
  const evidence = useEvidenceSeason({
    newestUpTo: seasonOfDate(parsedRequestedDate || todaySlateDate),
  });
  const { ready: evidenceReady, season, linked } = evidence;
  // The day's Targets are read for the date being viewed, in the Slate's own
  // Evidence season (crf04/statsplus#423); with no date in the URL the day is
  // not known until the Slate answers.
  const resolvedTargets = useResolvedTargets(
    explicitDate ?? (state.status === 'ready' ? state.slate.slateDate : undefined),
    {
      waiting: !evidenceReady || (explicitDate === null && state.status !== 'ready'),
      season,
    },
  );
  const liveEntries = resolvedTargets.entries.filter((entry) => entry.game);
  const targetBacktests = useTargetBacktests(liveEntries.length > 0, {
    season: backtestSeason(evidence),
    orDefault: !linked,
  });
  const now = useMinuteNow(state.status === 'ready');
  const slateDate =
    state.status === 'ready'
      ? state.slate.slateDate
      : invalidRequestedDate
        ? null
        : parsedRequestedDate || todaySlateDate;
  const isPast = slateDate ? slateDate < todaySlateDate : false;
  const poolPresentation =
    state.status === 'ready'
      ? getSurfaceFreshnessPresentation(state.slate.freshness.pool, 'pool', now)
      : null;
  const effectivePoolStatus =
    state.status === 'ready' && state.slate.freshness.pool.status === 'fresh'
      ? poolPresentation.status
      : state.status === 'ready'
        ? state.slate.freshness.pool.status
        : null;

  useEffect(() => {
    if (authLoading || !isAuthenticated) {
      setState({ status: 'idle', slate: null, error: null });
      return undefined;
    }
    if (!evidenceReady) return undefined;
    const controller = new AbortController();
    const resolved = resolvedFallback.current;
    resolvedFallback.current = null;
    if (
      explicitDate !== null &&
      resolved?.slate.slateDate === explicitDate &&
      resolved.season === season
    ) {
      setState({ status: 'ready', slate: resolved.slate, error: null });
      return undefined;
    }
    setState({ status: 'loading', slate: null, error: null });
    fetchSlate(explicitDate ?? undefined, {
      signal: controller.signal,
      ...(season ? { season } : {}),
      ...(explicitDate === null ? { fallback: 'next_game_day' } : {}),
    })
      .then((slate) => {
        if (explicitDate === null && slate.fallback) {
          resolvedFallback.current = { slate, season };
          replaceTo(withSeason(`/matchups?date=${slate.slateDate}`, linked), { replace: true });
          return;
        }
        setState({ status: 'ready', slate, error: null });
      })
      .catch((error) => {
        if (!isRequestCancelled(error)) {
          setState({
            status: 'error',
            slate: null,
            error: getRequestErrorMessage(error, 'Unable to load this slate. Please try again.'),
            refusal: isSeasonRefusal(error) ? error : null,
          });
        }
      });
    return () => controller.abort();
  }, [
    authLoading,
    isAuthenticated,
    explicitDate,
    requestedDate,
    replaceTo,
    evidenceReady,
    season,
    linked,
  ]);

  const navigate = (nextDate) =>
    setSearchParams({
      ...(nextDate ? { date: nextDate } : {}),
      ...(linked ? { [SEASON_PARAM]: linked } : {}),
    });

  return {
    authLoading,
    isAuthenticated,
    state,
    evidence,
    season,
    linked,
    requestedDate,
    slateDate,
    todaySlateDate,
    navigate,
    resolvedTargets,
    liveEntries,
    targetBacktests,
    now,
    poolPresentation,
    poolMessage:
      state.status !== 'ready'
        ? null
        : isPast
          ? getStatusPresentation(effectivePoolStatus).historicalPoolMessage
          : getStatusPresentation(effectivePoolStatus).currentPoolMessage,
    note:
      state.status === 'ready'
        ? trailingNote(state.slate.trailing, state.slate.seasonContext)
        : null,
  };
}
