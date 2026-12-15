import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCalendarDate, getTodaySlateDate } from '../calendarDate';
import { fetchSlateEdges } from '../slateEdgesApi';
import { signedPercent, rankPhrase } from '../home/homeFormat';
import { formatObservedShare, targetSliceLabel } from '../targets/targetCatalog';

const Matchup = ({ label, pick }) => {
  if (!pick) return null;
  const { reason } = pick;
  return (
    <article className="demo-pick">
      <small>
        {label} · {pick.tricode} vs {pick.opponent}
      </small>
      <div>
        <strong>{pick.name}</strong> <b>{signedPercent(pick.value, 1)}</b>
      </div>
      <p>
        He averages {pick.seasonScoring.toFixed(1)} points per game.
        {reason && (
          <>
            {' '}
            {targetSliceLabel(reason.base, reason.sliceKey)} accounts for{' '}
            {formatObservedShare(reason.share)} of his plays. {pick.opponent}{' '}
            {reason.opponentRank === 30
              ? 'allow the most'
              : reason.opponentRank === 1
                ? 'allow the fewest'
                : rankPhrase(reason.opponentRank)}{' '}
            points on that play type.
          </>
        )}
      </p>
    </article>
  );
};

export default function LiveSlate() {
  const [attempt, setAttempt] = useState(0);
  const [edges, setEdges] = useState();
  useEffect(() => {
    const controller = new AbortController();
    const show = (data) => {
      if (!controller.signal.aborted) setEdges(data);
    };
    fetchSlateEdges({ fallback: 'next_game_day', signal: controller.signal }).then(show, () =>
      show(null),
    );
    return () => controller.abort();
  }, [attempt]);

  if (edges === undefined) return <p role="status">Checking the NBA slate…</p>;
  if (!edges)
    return (
      <div role="status">
        The slate is unavailable. You can still try a replay.{' '}
        <button
          className="guide-copy"
          type="button"
          onClick={() => {
            setEdges(undefined);
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  const { best, toughest } = edges.spotlight;
  return (
    <div aria-live="polite" className="demo-live">
      <strong>
        {edges.slateDate !== getTodaySlateDate() && 'Alternate game day · '}
        {formatCalendarDate(edges.slateDate)} · Eastern
      </strong>
      {best || toughest ? (
        <>
          <div className="demo-picks">
            <Matchup label="Most favorable" pick={best} />
            <Matchup label="Toughest" pick={toughest} />
          </div>
          <p>
            Points matchup scores compare the defense with league average for each player’s scoring
            mix. They aren’t projections.
          </p>
        </>
      ) : (
        <p>No standout points matchups for this slate. Try a recorded question instead.</p>
      )}
      <Link to={'/matchups?date=' + edges.slateDate}>Explore this slate</Link>
    </div>
  );
}
