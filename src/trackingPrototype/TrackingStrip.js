/* PROTOTYPE — throwaway. Variant C: tracking averages in the row style of the Play-by-play strip. */
import { useVariant } from './mode';

const CELLS = [
  ['TOUCHES', 'Touches'],
  ['PASSES_MADE', 'Passes'],
  ['AST_PTS_CREATED', 'Points from assists'],
];

const TrackingStrip = ({ averages }) => {
  const { variant } = useVariant();
  const [filtered, season] = averages ?? [];
  if (variant !== 'C' || filtered?.TOUCHES == null) return null;
  const tone = (key) => {
    const ratio = filtered[key] / season[key];
    return ratio > 1.05 ? ' is-up' : ratio < 0.95 ? ' is-down' : '';
  };
  return (
    <section className="pbp-strip" aria-label="Tracking strip">
      <span className="pbp-strip-title">Tracking</span>
      {CELLS.map(([key, label]) => (
        <span key={key} className="pbp-strip-cell">
          <span className="pbp-strip-label">{label}</span>
          <span className={`pbp-strip-value${tone(key)}`}>{filtered[key].toFixed(1)}</span>
          <span className="pbp-strip-season">from {season[key].toFixed(1)}</span>
        </span>
      ))}
    </section>
  );
};

export default TrackingStrip;
