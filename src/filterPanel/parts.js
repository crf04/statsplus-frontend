import { playByPlayColumns } from '../playByPlay';
// Controls shared by the filter editors.
import ReactSlider from 'react-slider';
import { formatNumber } from '../numberUtils';
import { OPPONENT_FILTERS, RANK_TEAM_LIMIT } from '../opponentFilters';
import {
  DEFENSIVE_CATEGORY_PILL_LABELS,
  STAT_COLUMNS,
  STAT_LABELS,
  STAT_PRECISION,
  defensiveCategoryItems,
} from './useFilterPanel';

export const fmt = (value, digits = 0) =>
  digits === 0 ? String(Math.round(value)) : formatNumber(value, digits);

/* Thin two-thumb range. Values are read beside the label, not inside the
   thumbs, so the thumbs can be small and the track can be the full width. */
export const Range = ({ value, min, max, step = 1, onChange, labels, digits = 0 }) => (
  <ReactSlider
    className="fp-range"
    thumbClassName="fp-range-thumb"
    trackClassName="fp-range-track"
    value={value}
    min={min}
    max={max}
    step={step}
    pearling
    minDistance={0}
    ariaLabel={labels}
    ariaValuetext={(state) => fmt(state.valueNow, digits)}
    onChange={onChange}
  />
);

export const Segmented = ({ options, value, onChange, name }) => (
  <div className="fp-seg" role="radiogroup" aria-label={name}>
    {options.map((option) => {
      const key = typeof option === 'string' ? option : option.value;
      const label = typeof option === 'string' ? option : option.label;
      return (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          className={value === key ? 'is-on' : ''}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      );
    })}
  </div>
);

/* Teammate search. Each suggestion is added on or off court by its own
   button, so the state is always chosen together with the name. */
export const TeammateSearch = ({ panel }) => (
  <div className="fp-teammate">
    <input
      className="fp-input"
      type="text"
      value={panel.playerInput}
      onChange={(e) => panel.changePlayerSearch(e.target.value)}
      onKeyDown={panel.playerSearchKeyDown}
      placeholder="Search a teammate…"
      aria-label="Teammate"
    />
    {panel.playerSuggestions.length > 0 && (
      <ul className="fp-suggest">
        {panel.playerSuggestions.map((name) => (
          <li key={name}>
            <span>{name}</span>
            <button
              type="button"
              className="fp-suggest-on"
              aria-label={`Add ${name} on court`}
              onClick={() => panel.addPlayer(name, 'on')}
            >
              On
            </button>
            <button
              type="button"
              className="fp-suggest-off"
              aria-label={`Add ${name} off court`}
              onClick={() => panel.addPlayer(name, 'off')}
            >
              Off
            </button>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const StatSelect = ({ panel, id, columns = STAT_COLUMNS }) => (
  <select
    id={id}
    className="fp-select"
    value={panel.selectedSelfFilter}
    onFocus={panel.ensureSeason}
    onPointerDown={panel.ensureSeason}
    onChange={(e) => panel.selectSelfStat(e.target.value)}
    aria-label="Stat"
  >
    <option value="">Choose a stat…</option>
    {columns.map((column) => (
      <option key={column} value={column}>
        {STAT_LABELS[column] || column} ({column})
      </option>
    ))}
    {columns === STAT_COLUMNS && playByPlayColumns.some(({ key }) => panel.columnRanges[key]) && (
      <optgroup label="Play-by-play">
        {playByPlayColumns
          .filter(({ key }) => panel.columnRanges[key])
          .map(({ key }) => (
            <option key={key} value={key}>
              {STAT_LABELS[key]}
            </option>
          ))}
      </optgroup>
    )}
  </select>
);

/* The slider for the stat being built, or why it is not there yet. */
export const StatRange = ({ panel }) => {
  const column = panel.selectedSelfFilter;
  if (!column) return null;
  const bounds = panel.columnRanges[column];
  if (!bounds || !panel.selfFilterRange) {
    return (
      <div className="fp-note" role="status">
        {panel.seasonGameLogsFailed
          ? "Couldn't load this player's season, so there is no range to offer."
          : 'Loading the season range…'}
      </div>
    );
  }
  const precision = STAT_PRECISION[column];
  const digits = precision ? precision.digits : bounds.max - bounds.min < 10 ? 1 : 0;
  return (
    <div className="fp-statrange">
      <div className="fp-rowlabel">
        <span>{STAT_LABELS[column] || column}</span>
        <span className="fp-val">
          {fmt(panel.selfFilterRange[0], digits)}–{fmt(panel.selfFilterRange[1], digits)}
        </span>
      </div>
      <Range
        value={panel.selfFilterRange}
        min={bounds.min}
        max={bounds.max}
        step={precision ? precision.step : 0.1 * (digits ? 1 : 10)}
        digits={digits}
        onChange={panel.setSelfFilterRange}
        labels={[`Minimum ${column}`, `Maximum ${column}`]}
      />
      <div className="fp-scale">
        <span>{fmt(bounds.min, digits)}</span>
        <span>season range</span>
        <span>{fmt(bounds.max, digits)}</span>
      </div>
    </div>
  );
};

export const selfChipLabel = (filter) => {
  const precision = STAT_PRECISION[filter.column];
  const digits = precision
    ? precision.digits
    : filter.range.every((v) => Number.isInteger(v))
      ? 0
      : 1;
  const name =
    filter.column.startsWith('PBP_') ||
    ['USG_PCT', 'REB_CHANCES', 'POTENTIAL_AST', 'REB_CONV_PCT', 'AST_CONV_PCT'].includes(
      filter.column,
    )
      ? STAT_LABELS[filter.column]
      : filter.column;
  return `${name} ${fmt(filter.range[0], digits)}–${fmt(filter.range[1], digits)}`;
};

/* Team Filter editor: category tabs, metric, rank window, add. */
export const TeamFilterBuilder = ({ panel, onAdded }) => (
  <div className="fp-defense">
    <div className="fp-tabs" role="tablist" aria-label="Defense category">
      {OPPONENT_FILTERS.map((group) => (
        <button
          key={group.category}
          type="button"
          role="tab"
          aria-selected={group.category === panel.activeDefensiveCategory}
          className={group.category === panel.activeDefensiveCategory ? 'is-on' : ''}
          onClick={() => panel.changeDefensiveCategory(group.category)}
        >
          {DEFENSIVE_CATEGORY_PILL_LABELS[group.category]}
        </button>
      ))}
    </div>
    <select
      className="fp-select"
      aria-label="Defensive metric"
      value={panel.selectedDefensiveFilter}
      onChange={(e) => panel.setSelectedDefensiveFilter(e.target.value)}
    >
      <option value="None">Choose a metric…</option>
      {defensiveCategoryItems(panel.activeDefensiveCategory).map((item) => (
        <option key={item.token} value={item.token}>
          {item.label}
        </option>
      ))}
    </select>
    <div className="fp-rowlabel">
      <span>Opponent rank</span>
      <span className="fp-val">
        {panel.rankRange[0]}–{panel.rankRange[1]}
      </span>
    </div>
    <Range
      value={panel.rankRange}
      min={1}
      max={RANK_TEAM_LIMIT}
      onChange={panel.setRankRange}
      labels={['From rank', 'To rank']}
    />
    <div className="fp-scale">
      <span>1 · allows the fewest</span>
      <span>30 · allows the most</span>
    </div>
    <button
      type="button"
      className="fp-btn-ghost fp-btn-block"
      disabled={!panel.canAddFilter}
      onClick={() => {
        if (panel.addDefensiveFilter()) onAdded?.();
      }}
    >
      {panel.selectedDefensiveFilter === 'None'
        ? 'Pick a metric to add'
        : `Add: ${panel.opponentFilterLabel(panel.selectedDefensiveFilter)}, ranks ${panel.rankRange[0]}–${panel.rankRange[1]}`}
    </button>
  </div>
);
