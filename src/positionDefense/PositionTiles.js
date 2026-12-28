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

const toneOf = (cell) => {
  const rounded = cell.vsExpected === null ? 0 : Math.round(cell.vsExpected * 100);
  if (cell.thin || rounded === 0) return 'pd-flat';
  return rounded > 0 ? 'pd-up' : 'pd-down';
};

// The tint: soft (allows more) or tough, and how far.
const heatOf = (cell) => {
  if (cell.thin || cell.vsExpected === null) return '';
  const size = Math.abs(cell.vsExpected * 100);
  if (size < 3) return '';
  return ` pd-heat-${cell.vsExpected > 0 ? 'up' : 'down'}-${size >= 10 ? 2 : 1}`;
};

const thinReason = (cell) =>
  `${positionName(cell.position)} average ${cell.average.toFixed(1)} ${cell.stat} a game: too few to read.`;

const describe = (cell) => {
  const name = positionName(cell.position);
  const reading =
    cell.vsExpected === null
      ? `${name}: no comparison`
      : `${name} ${formatPct(cell.vsExpected)}, rank ${cell.rank} of 30`;
  return cell.mine ? `${reading}, this player’s position` : reading;
};

const hoverText = (cell, team) => {
  if (cell.vsExpected === null) return `${positionName(cell.position)} vs ${team}: no comparison`;
  const allowed = cell.allowedPerGame === null ? '' : ` · ${cell.allowedPerGame.toFixed(1)} a game`;
  return `${positionName(cell.position)} vs ${team}: ${formatPct(cell.vsExpected)} ${cell.stat} vs their other games${allowed} · rank ${cell.rank} of 30 (30 allows the most)`;
};

function Tile({ cell, team, onNote }) {
  const className = `pd-tile${heatOf(cell)}${cell.thin ? ' pd-thin' : ''}${
    cell.mine ? ' pd-mine' : ''
  }`;
  const body = (
    <>
      <span className="pd-tile-name">{positionName(cell.position)}</span>
      <b className={toneOf(cell)}>{cell.vsExpected === null ? '—' : formatPct(cell.vsExpected)}</b>
      {cell.rank !== null && (
        <i className="pd-rank" style={{ '--rank': cell.rank }}>
          {cell.rank}
        </i>
      )}
    </>
  );
  // A greyed cell is a button, so a tap says why.
  if (cell.thin)
    return (
      <button
        type="button"
        className={className}
        title={thinReason(cell)}
        aria-label={`${describe(cell)}. ${thinReason(cell)}`}
        onClick={() => onNote(cell)}
      >
        {body}
      </button>
    );
  return (
    <span
      className={className}
      role="img"
      aria-label={describe(cell)}
      title={hoverText(cell, team)}
    >
      {body}
    </span>
  );
}

/*
 * One defense against Guards, Wings and Bigs over PG to C, for one stat, each
 * cell against those players' own averages with its rank (30 allows the
 * most). The viewed player's own two are outlined. With no `title`, a heading
 * outside names it, and `label` is the region's name.
 */
export default function PositionTiles({
  rows,
  team,
  stat,
  title,
  label = title,
  subtitle,
  className = '',
}) {
  const [note, setNote] = useState(null);
  const toggle = (cell) =>
    setNote((current) =>
      current?.position === cell.position && current?.stat === cell.stat ? null : cell,
    );
  if (!rows.length) return null;
  return (
    <section className={`position-defense ${className}`} aria-label={`${label}, ${stat}`}>
      <div className="pd-head">
        {title && <h3>{title}</h3>}
        <span className="pd-stat">{stat}</span>
        {subtitle && <span className="pd-sub">{subtitle}</span>}
      </div>
      {rows.map((cells) => (
        <div className="pd-tiles" key={cells[0].position} style={{ '--n': cells.length }}>
          {cells.map((cell) => (
            <Tile key={cell.position} cell={cell} team={team} onNote={toggle} />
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
