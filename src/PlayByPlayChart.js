import { useId, useState } from 'react';
import { formatGameLogDate } from './calendarDate';
import { formatPlayByPlay } from './playByPlay';

export default function PlayByPlayChart({ games, columns }) {
  const [selected, setSelected] = useState();
  const [hovered, setHovered] = useState();
  const description = useId();
  const metric = columns.find((column) => column.key === selected) ?? columns[0];
  const points = [...games]
    .sort((a, b) => Date.parse(a.GAME_DATE) - Date.parse(b.GAME_DATE))
    .map((game) => {
      const value = game[metric.key];
      const date = formatGameLogDate(game.GAME_DATE);
      return {
        date,
        value,
        detail: [
          date,
          game.MATCHUP,
          value == null ? 'unavailable' : formatPlayByPlay(metric, value),
        ]
          .filter(Boolean)
          .join(' · '),
      };
    });
  const values = points.map((point) => point.value).filter((value) => value != null);
  const peak = values.length ? Math.max(...values) : null;
  const current = points[hovered] ?? points.at(-1);
  return (
    <div className="pbp-chart">
      <label>
        By game
        <select
          aria-label="Chart metric"
          value={metric.key}
          onChange={(event) => setSelected(event.target.value)}
        >
          {columns.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="pbp-readout">{current.detail}</div>
      <div
        className="pbp-plot"
        role="img"
        aria-label={metric.label + ' by game'}
        aria-describedby={description}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setHovered(undefined);
        }}
      >
        {peak == null ? (
          <span>No data for these games</span>
        ) : (
          <>
            <span>{formatPlayByPlay(metric, peak)}</span>
            <div className="pbp-bars">
              {points.map((point, index) => (
                <span
                  key={index}
                  onPointerEnter={() => setHovered(index)}
                  className={point === current ? 'active' : ''}
                >
                  {point.value == null ? (
                    '–'
                  ) : (
                    <i style={{ height: (peak ? (100 * point.value) / peak : 0) + '%' }} />
                  )}
                </span>
              ))}
            </div>
            <div className="pbp-dates">
              <span>{points[0].date}</span>
              {points.length > 1 && <span>{points.at(-1).date}</span>}
            </div>
          </>
        )}
      </div>
      <span hidden id={description}>
        {points.map((point) => point.detail).join(', ')}
      </span>
    </div>
  );
}
