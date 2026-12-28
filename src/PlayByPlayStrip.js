import './PlayByPlayStrip.css';
import { formatPlayByPlay, playByPlayForLineType } from './playByPlay';
import { groupsFor, isMerged, stripTracking, useVariant } from './trackingPrototype/mode';

// Like the Per 36 card: more than 5% either side of the season value is a move.
const tone = (filtered, season) => {
  if (filtered == null || season == null || season === 0) return '';
  // The same ratio test as the Per 36 card, so exactly 5% stays neutral.
  const ratio = filtered / season;
  return ratio > 1.05 ? ' is-up' : ratio < 0.95 ? ' is-down' : '';
};

// "8 of 10 games" by the best-covered metric shown; null when every filtered
// game has play-by-play.
const coverageText = (coverage, keys) => {
  if (!coverage) return null;
  const total = coverage.TOTAL;
  const covered = Math.max(0, ...keys.map((key) => coverage[key] ?? 0));
  return covered === total ? null : `${covered} of ${total} games`;
};

// The play-by-play averages behind the charted stat, filtered against season.
const PlayByPlayStrip = ({ lineType, averages, onOpenAll }) => {
  const { variant } = useVariant();
  const playByPlayGroups = groupsFor(variant);
  const playByPlayColumns = playByPlayGroups.flatMap((group) => group.columns);
  const pbpKeys = Object.hasOwn(playByPlayForLineType, lineType)
    ? playByPlayForLineType[lineType]
    : [];
  const keys = [...stripTracking(variant, lineType), ...pbpKeys];
  const [filtered, season] = averages ?? [];
  if (!keys.some((key) => filtered?.[key] != null || season?.[key] != null)) return null;
  const columns = keys.map((key) => playByPlayColumns.find((column) => column.key === key));
  const coverage = coverageText(filtered?.PBP_COVERAGE, pbpKeys);
  const category = playByPlayGroups.find((group) => group.columns.includes(columns[0])).label;
  // Game Logs offers its Play-by-play view only when a filtered game has a
  // value, which a filtered average then has too; without one, no link.
  const canOpen = playByPlayColumns.some(({ key }) => filtered?.[key] != null);
  return (
    <section className="pbp-strip" aria-label="Play-by-play strip">
      <span className="pbp-strip-title">
        {isMerged(variant) ? 'Advanced' : 'Play-by-play'}
        {coverage && (
          <span className="pbp-strip-coverage">
            {' '}
            · {isMerged(variant) && 'play-by-play '}
            {coverage}
          </span>
        )}
      </span>
      {columns.map((column) => (
        <span key={column.key} className="pbp-strip-cell">
          <span className="pbp-strip-label">{column.label}</span>
          <span className={'pbp-strip-value' + tone(filtered?.[column.key], season?.[column.key])}>
            {formatPlayByPlay(column, filtered?.[column.key], true)}
          </span>
          <span className="pbp-strip-season">
            from {formatPlayByPlay(column, season?.[column.key], true)}
          </span>
        </span>
      ))}
      {canOpen && (
        <button type="button" className="pbp-strip-link" onClick={() => onOpenAll(category)}>
          All {playByPlayColumns.length} metrics →
        </button>
      )}
    </section>
  );
};

export default PlayByPlayStrip;
