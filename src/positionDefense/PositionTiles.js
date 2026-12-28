import { useState } from 'react';
import { figuresFor, positionName } from './positionDefenseApi';
import './PositionTiles.css';

// The rows of tiles to show: groups over depth positions, each only when the
// read has it for this stat. Empty when there is nothing to show.
export const positionRows = (tables, team, market, playerId) =>
  [tables.group, tables.depth]
    .map((table) => figuresFor(table, team, market, playerId))
    .filter(Boolean);

export const formatPct = (vsExpected) => {
  const rounded = Math.round(vsExpected * 100);
  return `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)}%`;
};

const toneOf = (figure) => {
  const rounded = figure.vsExpected === null ? 0 : Math.round(figure.vsExpected * 100);
  if (figure.thin || rounded === 0) return 'pd-flat';
  return rounded > 0 ? 'pd-up' : 'pd-down';
};

// The tint: soft (allows more) or tough, and how far.
const heatOf = (figure) => {
  if (figure.thin || figure.vsExpected === null) return '';
  const size = Math.abs(figure.vsExpected * 100);
  if (size < 3) return '';
  return ` pd-heat-${figure.vsExpected > 0 ? 'up' : 'down'}-${size >= 10 ? 2 : 1}`;
};

const thinReason = (figure) =>
  `${positionName(figure.position)} average ${figure.average.toFixed(1)} ${figure.stat} a game: too few to read.`;

const describe = (figure) => {
  const name = positionName(figure.position);
  const reading =
    figure.vsExpected === null
      ? `${name}: no comparison`
      : `${name} ${formatPct(figure.vsExpected)}, rank ${figure.rank} of 30`;
  return figure.mine ? `${reading}, this player’s position` : reading;
};

const hoverText = (figure, team) => {
  if (figure.vsExpected === null)
    return `${positionName(figure.position)} vs ${team}: no comparison`;
  const allowed =
    figure.allowedPerGame === null ? '' : ` · ${figure.allowedPerGame.toFixed(1)} a game`;
  return `${positionName(figure.position)} vs ${team}: ${formatPct(figure.vsExpected)} ${figure.stat} vs their other games${allowed} · rank ${figure.rank} of 30 (30 allows the most)`;
};

function Tile({ figure, team, onNote }) {
  const className = `pd-tile${heatOf(figure)}${figure.thin ? ' pd-thin' : ''}${
    figure.mine ? ' pd-mine' : ''
  }`;
  const body = (
    <>
      <span className="pd-tile-name">{positionName(figure.position)}</span>
      <b className={toneOf(figure)}>
        {figure.vsExpected === null ? '—' : formatPct(figure.vsExpected)}
      </b>
      {figure.rank !== null && (
        <i className="pd-rank" style={{ '--rank': figure.rank }}>
          {figure.rank}
        </i>
      )}
    </>
  );
  // A greyed figure is a button, so a tap says why.
  if (figure.thin)
    return (
      <button
        type="button"
        className={className}
        title={thinReason(figure)}
        aria-label={`${describe(figure)}. ${thinReason(figure)}`}
        onClick={() => onNote(figure)}
      >
        {body}
      </button>
    );
  return (
    <span
      className={className}
      role="img"
      aria-label={describe(figure)}
      title={hoverText(figure, team)}
    >
      {body}
    </span>
  );
}

/*
 * One defense against Guards, Wings and Bigs over PG to C, for one stat, each
 * figure against those players' own averages with its rank (30 allows the
 * most). The viewed player's own two are outlined.
 */
export default function PositionTiles({ rows, team, stat, title, subtitle, className = '' }) {
  const [note, setNote] = useState(null);
  const toggle = (figure) =>
    setNote((current) =>
      current?.position === figure.position && current?.stat === figure.stat ? null : figure,
    );
  if (!rows.length) return null;
  return (
    <section className={`position-defense ${className}`} aria-label={`${title}, ${stat}`}>
      <div className="pd-head">
        <h3>{title}</h3>
        <span className="pd-stat">{stat}</span>
        {subtitle && <span className="pd-sub">{subtitle}</span>}
      </div>
      {rows.map((figures) => (
        <div className="pd-tiles" key={figures[0].position} style={{ '--n': figures.length }}>
          {figures.map((figure) => (
            <Tile key={figure.position} figure={figure} team={team} onNote={toggle} />
          ))}
        </div>
      ))}
      {note && note.stat === stat && (
        <p className="pd-note" role="status">
          {thinReason(note)}
          <button type="button" aria-label="Hide" onClick={() => setNote(null)}>
            ×
          </button>
        </p>
      )}
    </section>
  );
}
