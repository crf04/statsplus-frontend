import './PlayByPlayStrip.css';
import {
  formatPlayByPlay,
  playByPlayColumns,
  playByPlayForLineType,
  playByPlayGroups,
} from './playByPlay';

// Like the Per 36 card: more than 5% either side of the season value is a move.
const tone = (filtered, season) => {
  if (filtered == null || season == null || season === 0) return '';
  // The same ratio test as the Per 36 card, so exactly 5% stays neutral.
  const ratio = filtered / season;
  return ratio > 1.05 ? ' is-up' : ratio < 0.95 ? ' is-down' : '';
};

// "All 10 filtered games…", or "8 of 10…" by the best-covered metric shown.
const coverageText = (coverage, keys) => {
  if (!coverage) return null;
  const total = coverage.TOTAL;
  const covered = Math.max(0, ...keys.map((key) => coverage[key] ?? 0));
  return covered === total
    ? `All ${total} filtered games have play-by-play`
    : `${covered} of ${total} filtered games have play-by-play`;
};

// The play-by-play averages behind the charted stat, filtered against season.
const PlayByPlayStrip = ({ lineType, averages, onOpenAll }) => {
  const keys = Object.hasOwn(playByPlayForLineType, lineType)
    ? playByPlayForLineType[lineType]
    : [];
  const [filtered, season] = averages ?? [];
  if (!keys.some((key) => filtered?.[key] != null || season?.[key] != null)) return null;
  const columns = keys.map((key) => playByPlayColumns.find((column) => column.key === key));
  const coverage = coverageText(filtered?.PBP_COVERAGE, keys);
  const category = playByPlayGroups.find((group) => group.columns.includes(columns[0])).label;
  // Game Logs offers its Play-by-play view only when a filtered game has a
  // value, which a filtered average then has too; without one, no link.
  const canOpen = playByPlayColumns.some(({ key }) => filtered?.[key] != null);
  return (
    <section className="pbp-strip" aria-label="Play-by-play strip">
      <div className="pbp-strip-cells">
        {columns.map((column) => (
          <div key={column.key} className="pbp-strip-cell">
            <span className="pbp-strip-label">{column.label}</span>
            <span
              className={'pbp-strip-value' + tone(filtered?.[column.key], season?.[column.key])}
            >
              {formatPlayByPlay(column, filtered?.[column.key], true)}
            </span>
            <span className="pbp-strip-season">
              from {formatPlayByPlay(column, season?.[column.key], true)}
            </span>
          </div>
        ))}
      </div>
      <div className="pbp-strip-foot">
        <span>Play-by-play · per game{coverage && ` · ${coverage}`}</span>
        {canOpen && (
          <button type="button" className="pbp-strip-link" onClick={() => onOpenAll(category)}>
            All {playByPlayColumns.length} metrics →
          </button>
        )}
      </div>
    </section>
  );
};

export default PlayByPlayStrip;
