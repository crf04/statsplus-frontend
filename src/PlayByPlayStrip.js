import './PlayByPlayStrip.css';
import {
  advancedColumns,
  advancedForLineType,
  advancedGroups,
  formatPlayByPlay,
} from './playByPlay';

// Like the Per 36 card: more than 5% either side of the season value is a move.
const tone = (filtered, season) => {
  if (filtered == null || season == null || season === 0) return '';
  // The same ratio test as the Per 36 card, so exactly 5% stays neutral.
  const ratio = filtered / season;
  return ratio > 1.05 ? ' is-up' : ratio < 0.95 ? ' is-down' : '';
};

// The tracking and play-by-play averages behind the charted stat, filtered against season.
const PlayByPlayStrip = ({ lineType, averages, onOpenAll }) => {
  const [filtered, season] = averages ?? [];
  const has = ({ key }) => filtered?.[key] != null || season?.[key] != null;
  // As in Game Logs, a value no season game has is left out rather than dashed.
  const offered = advancedColumns.filter((column) =>
    column.tracking ? has(column) : season?.PBP_COVERAGE?.[column.key] !== 0,
  );
  const columns = (
    Object.hasOwn(advancedForLineType, lineType) ? advancedForLineType[lineType] : []
  ).flatMap((key) => offered.find((column) => column.key === key) ?? []);
  if (!columns.some(has)) return null;
  // The stat's own category: touches sit in Playmaking whatever is charted.
  const own = columns.find((column) => !column.tracking) ?? columns[0];
  const category = advancedGroups.find((group) => group.columns.includes(own)).label;
  // Game Logs offers its Advanced view only when a filtered game has a
  // value, which a filtered average then has too; without one, no link.
  const canOpen = offered.some(({ key }) => filtered?.[key] != null);
  return (
    <section className="pbp-strip" aria-label="Advanced strip">
      <span className="pbp-strip-title">Advanced</span>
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
          All {offered.length} metrics →
        </button>
      )}
    </section>
  );
};

export default PlayByPlayStrip;
