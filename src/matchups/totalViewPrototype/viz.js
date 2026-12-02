/*
 * PROTOTYPE — throwaway (branch prototype/matchup-total-view).
 * Chart variants of the total view: court map, radar, opportunity scatter and
 * a dumbbell of both defenses. Every row the market tab allows is plotted.
 */
import { useState } from 'react';
import { sheetEntries } from './variants';

export const sigmaText = (s) => `${s > 0 ? '+' : s < 0 ? '−' : ''}${Math.abs(s).toFixed(1)}σ`;
export const pctText = (p) =>
  p === null || p === undefined
    ? '—'
    : `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(Math.round(p))}%`;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const AX = 3;
// Phones get a narrower drawing so chart text stays readable once scaled.
const NARROW = typeof window !== 'undefined' && window.innerWidth < 720;
export const heatFill = (s) => {
  if (Math.abs(s) < 0.25) return 'var(--ct-surface-2, rgba(127,127,127,0.08))';
  const strength = Math.round(18 + (clamp(Math.abs(s), 0, 2.5) / 2.5) * 62);
  return `color-mix(in srgb, var(${s > 0 ? '--ct-hit' : '--ct-miss'}) ${strength}%, var(--ct-surface, #fff))`;
};
const statLine = (e) =>
  `${pctText(e.stat.percentVsLeagueAverage)} vs league · ${sigmaText(e.stat.sigmaDeviation)} · ${e.stat.allowedPer48.toFixed(1)} per 48 · rank ${e.stat.rank} of 30`;

const sides = (teams, game) => {
  const away = teams.find((t) => t.teamId === game.away.teamId) || teams[0];
  const home = teams.find((t) => t.teamId === game.home.teamId) || teams[1];
  return { away, home };
};

/* One hover/tap readout per chart: a tooltip pinned under the chart. */
export function useTip() {
  const [tip, setTip] = useState(null);
  const bind = (content) => ({
    onMouseEnter: () => setTip(content),
    onFocus: () => setTip(content),
    onClick: () => setTip(content),
    tabIndex: 0,
    style: { cursor: 'pointer' },
  });
  const view = (
    <div className={`tv-tip${tip ? '' : ' tv-tip-empty'}`} aria-live="polite">
      {tip || 'Hover or tap a mark to read it.'}
    </div>
  );
  return { bind, view, clear: () => setTip(null) };
}

function TeamKey({ away, home }) {
  return (
    <div className="tv-key">
      <span>
        <i className="tv-swatch tv-away" /> What {away.tricode} allows
      </span>
      <span>
        <i className="tv-swatch tv-home" /> What {home.tricode} allows
      </span>
    </div>
  );
}

export function DivergingKey() {
  return (
    <div className="tv-legend" aria-hidden="true">
      <span>allows less</span>
      {[-2.5, -1.5, -0.75, 0, 0.75, 1.5, 2.5].map((s) => (
        <i key={s} style={{ background: heatFill(s) }} />
      ))}
      <span>allows more</span>
      <em>shade = σ from league average</em>
    </div>
  );
}

/* ------------------------------- F: court -------------------------------- */

export const ZONES = [
  // Drawn back to front: each later zone covers its part of the earlier one.
  { key: 'Above the Break 3', d: 'M0,0 H500 V470 H0 Z', label: [250, 395] },
  {
    key: 'Mid-Range',
    d: 'M30,0 L30,141.5 A237.5,237.5 0 0 0 470,141.5 L470,0 Z',
    label: [250, 245],
  },
  {
    key: 'Corner 3',
    d: 'M0,0 H30 V141.5 H0 Z M470,0 H500 V141.5 H470 Z',
    label: [15, 175],
    label2: [485, 175],
  },
  { key: 'In The Paint (Non-RA)', d: 'M170,0 H330 V190 H170 Z', label: [250, 150] },
  { key: 'Restricted Area', d: 'M210,0 L210,52 A40,40 0 0 0 290,52 L290,0 Z', label: [250, 84] },
];

function Court({ team, entries, column, bind, active }) {
  const byZone = (key) => entries.find((e) => e.group.sliceKey === key && e.column === column);
  return (
    <figure className={`tv-court${active ? ' tv-court-active' : ''}`}>
      <figcaption>What {team.tricode} allows</figcaption>
      <svg viewBox="-4 -4 508 478" role="img" aria-label={`${team.tricode} shot zones allowed`}>
        {ZONES.map((z) => {
          const e = byZone(z.key);
          return (
            <path
              key={z.key}
              d={z.d}
              fill={e ? heatFill(e.stat.sigmaDeviation) : 'transparent'}
              stroke="var(--ct-line-strong)"
              strokeWidth="2"
              {...(e ? bind(<TipBody title={`${team.tricode} · ${e.name}`} e={e} />) : {})}
            />
          );
        })}
        <circle cx="250" cy="52" r="7.5" fill="none" stroke="var(--ct-dim)" strokeWidth="2" />
        <line x1="220" y1="40" x2="280" y2="40" stroke="var(--ct-dim)" strokeWidth="3" />
        {ZONES.map((z) => {
          const e = byZone(z.key);
          if (!e) return null;
          const spots = [z.label, z.label2].filter(Boolean);
          const corner = z.key === 'Corner 3';
          const rim = z.key === 'Restricted Area';
          return spots.map(([x, y], i) => (
            <g key={`${z.key}${i}`} pointerEvents="none">
              <text
                x={x}
                y={y}
                textAnchor="middle"
                className="tv-court-pct"
                fontSize={corner ? 15 : rim ? 18 : 24}
              >
                {pctText(e.stat.percentVsLeagueAverage)}
              </text>
              {!corner && !rim && (
                <text x={x} y={y + 20} textAnchor="middle" className="tv-court-sub">
                  {sliceShort(z.key)} · #{e.stat.rank}
                </text>
              )}
            </g>
          ));
        })}
      </svg>
    </figure>
  );
}
const sliceShort = (key) =>
  ({
    'Above the Break 3': 'Above-break 3',
    'Mid-Range': 'Mid-range',
    'In The Paint (Non-RA)': 'Paint',
    'Restricted Area': 'Rim',
    'Corner 3': 'Corner 3',
  })[key] || key;

function TipBody({ title, e, extra }) {
  return (
    <>
      <b>{title}</b>
      <span>{statLine(e)}</span>
      {extra}
    </>
  );
}

function CourtMap({ teams, game, defenseTeam, windowKey, h, onTeam }) {
  const { away, home } = sides(teams, game);
  const tip = useTip();
  const [column, setColumn] = useState('Makes');
  // Shot zones read the same whatever the market tab says: the court is the whole picture.
  const entriesOf = (t) =>
    sheetEntries(t, windowKey, 'All', h).filter((e) => e.base === 'shotZones');
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading tv-heading">
        <h2 id="defense-sheet-heading">Where each defense gives up shots</h2>
        <p>Every shot zone for both teams. Green zones allow more than league average, red less.</p>
      </header>
      <div className="tv-viz-controls">
        <div className="segmented" role="group" aria-label="Measure">
          {['Attempts', 'Makes'].map((c) => (
            <button key={c} type="button" aria-pressed={column === c} onClick={() => setColumn(c)}>
              {c}
            </button>
          ))}
        </div>
        <DivergingKey />
      </div>
      <div className="tv-courts">
        {[away, home].map((t) => (
          <div key={t.teamId} onClick={() => onTeam(t.teamId)}>
            <Court
              team={t}
              entries={entriesOf(t)}
              column={column}
              bind={tip.bind}
              active={t.teamId === defenseTeam.teamId}
            />
          </div>
        ))}
      </div>
      {tip.view}
    </section>
  );
}

/* ------------------------------- G: radar -------------------------------- */

function Radar({ title, axes, series, bind }) {
  const R = 130;
  const C = 170;
  const n = axes.length;
  const rOf = (s) => ((clamp(s, -AX, AX) + AX) / (2 * AX)) * R;
  const pt = (i, r) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [C + r * Math.cos(a), C + r * Math.sin(a)];
  };
  return (
    <figure className="tv-radar">
      <figcaption>{title}</figcaption>
      <svg viewBox="-60 -10 460 360" role="img" aria-label={title}>
        {[-2, -1, 0, 1, 2, 3].map((s) => (
          <polygon
            key={s}
            points={axes.map((_, i) => pt(i, rOf(s)).join(',')).join(' ')}
            fill="none"
            stroke={s === 0 ? 'var(--ct-dim)' : 'var(--ct-line)'}
            strokeDasharray={s === 0 ? '4 3' : undefined}
            strokeWidth={s === 0 ? 1.5 : 1}
          />
        ))}
        <text x={C + 4} y={C - rOf(0) - 4} className="tv-axis-label">
          league avg
        </text>
        <text x={C + 4} y={C - rOf(2) - 4} className="tv-axis-label">
          +2σ
        </text>
        {axes.map((a, i) => {
          const [x, y] = pt(i, R + 16);
          const [x2, y2] = pt(i, R);
          return (
            <g key={a.key}>
              <line x1={C} y1={C} x2={x2} y2={y2} stroke="var(--ct-line)" />
              <text
                x={x}
                y={y}
                textAnchor={Math.abs(x - C) < 8 ? 'middle' : x > C ? 'start' : 'end'}
                dominantBaseline="middle"
                className="tv-radar-axis"
              >
                {a.label}
              </text>
            </g>
          );
        })}
        {series.map((s) => (
          <g key={s.key} className={`tv-series tv-${s.key}`}>
            <polygon
              points={axes
                .map((a, i) => pt(i, rOf(s.values[a.key]?.stat.sigmaDeviation ?? 0)).join(','))
                .join(' ')}
              className="tv-radar-area"
            />
            {axes.map((a, i) => {
              const e = s.values[a.key];
              if (!e) return null;
              const [x, y] = pt(i, rOf(e.stat.sigmaDeviation));
              return (
                <g key={a.key} {...bind(<TipBody title={`${s.team.tricode} · ${e.name}`} e={e} />)}>
                  <circle cx={x} cy={y} r="12" fill="transparent" />
                  <circle cx={x} cy={y} r="4.5" className="tv-radar-dot" />
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    </figure>
  );
}

function RadarView({ teams, game, windowKey, h }) {
  const { away, home } = sides(teams, game);
  const tip = useTip();
  const all = (t) => sheetEntries(t, windowKey, 'All', h);
  const build = (base, column) => {
    const pick = (t) =>
      Object.fromEntries(
        all(t)
          .filter((e) => e.base === base && e.column === column)
          .map((e) => [e.group.id, e]),
      );
    const a = pick(away);
    const b = pick(home);
    const axes = [...new Set([...Object.keys(a), ...Object.keys(b)])].map((key) => ({
      key,
      label: (a[key] || b[key]).short,
    }));
    return {
      axes,
      series: [
        { key: 'away', team: away, values: a },
        { key: 'home', team: home, values: b },
      ],
    };
  };
  const play = build('playTypes', 'Points');
  const zones = build('shotZones', 'Makes');
  const types = build('shotTypes', 'Makes');
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading tv-heading">
        <h2 id="defense-sheet-heading">The shape of both defenses</h2>
        <p>
          Each spoke is a Defense Sheet row. The dashed ring is league average; a point outside it
          means that defense allows more than average there.
        </p>
      </header>
      <TeamKey away={away} home={home} />
      <div className="tv-radars">
        <Radar title="Play types · points allowed" {...play} bind={tip.bind} />
        <Radar title="Shot zones · makes allowed" {...zones} bind={tip.bind} />
        {types.axes.length >= 3 && (
          <Radar title="Shot types · makes allowed" {...types} bind={tip.bind} />
        )}
      </div>
      {tip.view}
    </section>
  );
}

/* --------------------------- H: opportunity map --------------------------- */

function Opportunity({ team, players, market, windowKey, h }) {
  const tip = useTip();
  const entries = sheetEntries(team, windowKey, market, h);
  const points = entries.map((e) => {
    const leans = h.leansFor(players, e.base, e.group.sliceKey, e.group.shotValue, market);
    const top = leans[0];
    return { e, leans, y: top ? top.share.sigmaDeviation : 0, top };
  });
  const W = NARROW ? 380 : 640;
  const H = NARROW ? 340 : 400;
  const P = { l: 46, r: 16, t: 16, b: 44 };
  const yMax = Math.max(3, ...points.map((p) => p.y));
  const x = (s) => P.l + ((clamp(s, -AX, AX) + AX) / (2 * AX)) * (W - P.l - P.r);
  const y = (v) => H - P.b - (clamp(v, 0, yMax) / yMax) * (H - P.t - P.b);
  const labelled = points
    .filter((p) => p.e.stat.sigmaDeviation >= 1 && p.y >= 1)
    .sort((a, b) => b.e.stat.sigmaDeviation + b.y - (a.e.stat.sigmaDeviation + a.y))
    .slice(0, 6);
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading tv-heading">
        <h2 id="defense-sheet-heading">Soft spots someone will use</h2>
        <p>
          Every row: across, how much {team.tricode} allows vs league; up, how much the opposing
          player who leans on it most uses it vs league. Top-right is a soft spot with a taker.
        </p>
      </header>
      <svg viewBox={`0 0 ${W} ${H}`} className="tv-scatter" role="img" aria-label="Opportunity map">
        <rect x={x(1)} y={P.t} width={x(AX) - x(1)} height={y(1) - P.t} className="tv-quad" />
        <text x={x(AX) - 6} y={P.t + 14} textAnchor="end" className="tv-quad-label">
          soft + used
        </text>
        {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
          <g key={t}>
            <line
              x1={x(t)}
              x2={x(t)}
              y1={P.t}
              y2={H - P.b}
              stroke={t === 0 ? 'var(--ct-line-strong)' : 'var(--ct-line)'}
            />
            <text x={x(t)} y={H - P.b + 16} textAnchor="middle" className="tv-axis-label">
              {t === 0 ? 'avg' : sigmaText(t)}
            </text>
          </g>
        ))}
        {[0, 1, 2, 3]
          .filter((t) => t <= yMax)
          .map((t) => (
            <g key={t}>
              <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--ct-line)" />
              <text x={P.l - 6} y={y(t) + 4} textAnchor="end" className="tv-axis-label">
                {t === 0 ? 'none' : `+${t}σ`}
              </text>
            </g>
          ))}
        <text x={(W + P.l) / 2} y={H - 6} textAnchor="middle" className="tv-axis-title">
          {team.tricode} allows → (σ vs league)
        </text>
        <text
          transform={`translate(12 ${(H - P.b + P.t) / 2}) rotate(-90)`}
          textAnchor="middle"
          className="tv-axis-title"
        >
          top opposing player leans on it ↑
        </text>
        {points.map((p) => (
          <g
            key={p.e.id}
            {...tip.bind(
              <TipBody
                title={`${team.tricode} · ${p.e.name}`}
                e={p.e}
                extra={
                  <span>
                    {p.leans.length
                      ? p.leans
                          .slice(0, 4)
                          .map(
                            (l) =>
                              `${l.player.name} ${Math.round(l.share.share * 100)}% (${sigmaText(l.share.sigmaDeviation)})`,
                          )
                          .join(' · ')
                      : 'No opposing player leans on it more than league.'}
                  </span>
                }
              />,
            )}
          >
            <circle cx={x(p.e.stat.sigmaDeviation)} cy={y(p.y)} r="14" fill="transparent" />
            <circle
              cx={x(p.e.stat.sigmaDeviation)}
              cy={y(p.y)}
              r="5.5"
              className={`tv-sc-dot ${p.e.stat.sigmaDeviation >= 1 ? 'tv-soft' : p.e.stat.sigmaDeviation <= -1 ? 'tv-tough' : ''}`}
            />
          </g>
        ))}
        {labelled.map((p, i) => (
          <text
            key={p.e.id}
            x={
              x(p.e.stat.sigmaDeviation) + (x(p.e.stat.sigmaDeviation) > W * 0.7 || i % 2 ? -9 : 9)
            }
            y={y(p.y) + 4}
            textAnchor={x(p.e.stat.sigmaDeviation) > W * 0.7 || i % 2 ? 'end' : 'start'}
            className="tv-sc-label"
            pointerEvents="none"
          >
            {p.e.short} · {p.top.player.name.split(' ').slice(-1)[0]}
          </text>
        ))}
      </svg>
      {tip.view}
    </section>
  );
}

/* ------------------------------ I: dumbbell ------------------------------ */

function Dumbbell({ teams, game, market, windowKey, h }) {
  const { away, home } = sides(teams, game);
  const tip = useTip();
  const a = sheetEntries(away, windowKey, market, h);
  const b = sheetEntries(home, windowKey, market, h);
  const ids = [...new Set([...a, ...b].map((e) => e.id))];
  const rows = ids
    .map((id) => ({ id, a: a.find((e) => e.id === id), b: b.find((e) => e.id === id) }))
    .map((r) => ({ ...r, any: r.a || r.b }))
    .sort(
      (p, q) =>
        Math.max(q.a?.stat.sigmaDeviation ?? -9, q.b?.stat.sigmaDeviation ?? -9) -
        Math.max(p.a?.stat.sigmaDeviation ?? -9, p.b?.stat.sigmaDeviation ?? -9),
    );
  const W = NARROW ? 380 : 640;
  const L = NARROW ? 150 : 200;
  const R = 16;
  const ROW = 24;
  const top = 28;
  const H = top + rows.length * ROW + 10;
  const x = (s) => L + ((clamp(s, -AX, AX) + AX) / (2 * AX)) * (W - L - R);
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading tv-heading">
        <h2 id="defense-sheet-heading">
          Both defenses, every row · {away.tricode} @ {home.tricode}
        </h2>
        <p>
          One line per Defense Sheet row; each dot is how far that defense sits from league average.
          Right of the centre line, it allows more.
        </p>
      </header>
      <TeamKey away={away} home={home} />
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="tv-dumbbell"
        role="img"
        aria-label="Both defenses by row"
      >
        <rect
          x={x(1)}
          y={top - 6}
          width={x(AX) - x(1)}
          height={H - top}
          className="tv-band-soft-fill"
        />
        <rect
          x={x(-AX)}
          y={top - 6}
          width={x(-1) - x(-AX)}
          height={H - top}
          className="tv-band-tough-fill"
        />
        {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
          <g key={t}>
            <line
              x1={x(t)}
              x2={x(t)}
              y1={top - 6}
              y2={H - 4}
              stroke={t === 0 ? 'var(--ct-line-strong)' : 'var(--ct-line)'}
            />
            <text x={x(t)} y={14} textAnchor="middle" className="tv-axis-label">
              {t === 0 ? 'avg' : sigmaText(t)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cy = top + i * ROW + ROW / 2;
          const xs = [r.a, r.b].filter(Boolean).map((e) => x(e.stat.sigmaDeviation));
          return (
            <g key={r.id}>
              <text x={L - 10} y={cy + 4} textAnchor="end" className="tv-db-label">
                {r.any.name.length > (NARROW ? 24 : 30)
                  ? `${r.any.name.slice(0, NARROW ? 23 : 29)}…`
                  : r.any.name}
              </text>
              {xs.length === 2 && (
                <line
                  x1={xs[0]}
                  x2={xs[1]}
                  y1={cy}
                  y2={cy}
                  stroke="var(--ct-line-strong)"
                  strokeWidth="2"
                />
              )}
              {[
                ['away', away, r.a],
                ['home', home, r.b],
              ].map(([key, t, e]) =>
                e ? (
                  <g
                    key={key}
                    className={`tv-series tv-${key}`}
                    {...tip.bind(<TipBody title={`${t.tricode} · ${e.name}`} e={e} />)}
                  >
                    <circle cx={x(e.stat.sigmaDeviation)} cy={cy} r="11" fill="transparent" />
                    <circle
                      cx={x(e.stat.sigmaDeviation)}
                      cy={cy}
                      r="5.5"
                      className="tv-radar-dot"
                    />
                  </g>
                ) : null,
              )}
            </g>
          );
        })}
      </svg>
      {tip.view}
    </section>
  );
}

export const VIZ_VARIANTS = { F: CourtMap, G: RadarView, H: Opportunity, I: Dumbbell };
