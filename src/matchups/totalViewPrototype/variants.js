/*
 * PROTOTYPE — throwaway (branch prototype/matchup-total-view).
 * Five ways to read the whole Defense Sheet at once instead of hiding rows
 * under a 1σ / 2σ floor. Every variant shows every row the market tab allows.
 */
import { useState } from 'react';
import './totalView.css';
import { VIZ_VARIANTS } from './viz';
import { PLAYER_VARIANTS } from './players';

const sigmaText = (s) => `${s > 0 ? '+' : s < 0 ? '−' : ''}${Math.abs(s).toFixed(1)}σ`;
const pctText = (p) =>
  p === null || p === undefined
    ? '—'
    : `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(Math.round(p))}%`;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Soft (allows more) is green, tough is red; strength follows |σ| up to 2.5.
const heat = (s) => {
  const strength = Math.round((clamp(Math.abs(s), 0, 2.5) / 2.5) * 70);
  if (Math.abs(s) < 0.25) return 'transparent';
  return `color-mix(in srgb, var(${s > 0 ? '--ct-hit' : '--ct-miss'}) ${strength}%, transparent)`;
};
const band = (s) => (s >= 1 ? 'soft' : s <= -1 ? 'tough' : 'avg');

/* Every measure the sheet would show, flat, for one team and window. */
export const sheetEntries = (team, windowKey, market, h) =>
  h.SHEET_BASES.filter((base) => team.defenseSheet[base]).flatMap((base) => {
    const rows = team.defenseSheet[base].filter(
      (row) =>
        !(base === 'playTypes' && h.rowMeasure(row) === 'POSS') &&
        !(base === 'shotTypes' && h.isRareShotType(row)) &&
        row[windowKey] &&
        (market === 'All' || row.markets.includes(market)),
    );
    const multi = h.BASE_COLUMNS[base].length > 1;
    return h.groupBySlice(base, rows).flatMap((group) =>
      group.rows.map((row) => {
        const column = h.columnOf(row);
        return {
          id: `${base}|${group.id}|${column}`,
          base,
          group,
          column,
          name: multi ? `${group.name} · ${column.toLowerCase()}` : group.name,
          short: group.name,
          row,
          stat: row[windowKey],
          markets: row.markets,
        };
      }),
    );
  });

function Heading({ team, entries, title }) {
  const soft = entries.filter((e) => e.stat.sigmaDeviation >= 1).length;
  const tough = entries.filter((e) => e.stat.sigmaDeviation <= -1).length;
  return (
    <header className="sheet-heading tv-heading">
      <h2 id="defense-sheet-heading">{title || `What ${team.tricode} allows`}</h2>
      <p>
        All {entries.length} rows · <span className="tone-up">{soft} soft (≥1σ)</span> ·{' '}
        {entries.length - soft - tough} near average ·{' '}
        <span className="tone-down">{tough} tough (≤−1σ)</span>
      </p>
    </header>
  );
}

/* ------------------------------ A: heat grid ----------------------------- */

function HeatGrid({ team, players, market, windowKey, h }) {
  const entries = sheetEntries(team, windowKey, market, h);
  const bases = h.SHEET_BASES.filter((base) => entries.some((e) => e.base === base));
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <Heading team={team} entries={entries} />
      <Legend />
      <div className="tv-heat-bases">
        {bases.map((base) => {
          const mine = entries.filter((e) => e.base === base);
          const columns = h.BASE_COLUMNS[base].filter((c) => mine.some((e) => e.column === c));
          const groups = [...new Map(mine.map((e) => [e.group.id, e.group])).values()]
            .map((group) => ({
              group,
              cells: columns.map((c) =>
                mine.find((e) => e.group.id === group.id && e.column === c),
              ),
            }))
            .map((g) => ({
              ...g,
              lead: Math.max(...g.cells.filter(Boolean).map((e) => e.stat.sigmaDeviation)),
            }))
            .sort((a, b) => b.lead - a.lead);
          return (
            <section key={base} className="tv-heat-base" style={{ '--cols': columns.length }}>
              <div className="tv-heat-head">
                <h3>{h.BASE_LABELS[base]}</h3>
                {columns.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              {groups.map(({ group, cells }) => {
                const leans = h.leansFor(players, base, group.sliceKey, group.shotValue, market);
                return (
                  <div key={group.id} className="tv-heat-row">
                    <div className="tv-heat-name">
                      <b>{group.name}</b>
                      {leans.length > 0 && (
                        <small>
                          {leans
                            .slice(0, 2)
                            .map((l) => l.player.name.split(' ').slice(-1)[0])
                            .join(', ')}
                          {leans.length > 2 ? ` +${leans.length - 2}` : ''}
                        </small>
                      )}
                    </div>
                    {cells.map((e, i) =>
                      e ? (
                        <div
                          key={e.id}
                          className="tv-heat-cell"
                          style={{ background: heat(e.stat.sigmaDeviation) }}
                          title={h.cellTitle(e.stat)}
                        >
                          <b>{pctText(e.stat.percentVsLeagueAverage)}</b>
                          <small>
                            {sigmaText(e.stat.sigmaDeviation)} · #{e.stat.rank}
                          </small>
                        </div>
                      ) : (
                        <div key={i} className="tv-heat-cell tv-empty" />
                      ),
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </section>
  );
}

function Legend() {
  return (
    <div className="tv-legend" aria-hidden="true">
      <span>tough</span>
      {[-2.5, -1.5, -0.75, 0, 0.75, 1.5, 2.5].map((s) => (
        <i key={s} style={{ background: heat(s) }} />
      ))}
      <span>soft</span>
      <em>colour = σ from league average · % = vs league · # = rank (30 allows the most)</em>
    </div>
  );
}

/* ------------------------------ B: σ strips ------------------------------ */

const AXIS = 3;
const xOf = (s) => ((clamp(s, -AXIS, AXIS) + AXIS) / (2 * AXIS)) * 100;

function Strip({ entries, label, focus, onFocus }) {
  // Labels go to the rows past 1σ, alternating above and below to avoid collisions.
  // Only the most extreme few get a name, so labels stay readable.
  const labelled = entries
    .filter((e) => Math.abs(e.stat.sigmaDeviation) >= 1)
    .sort((a, b) => Math.abs(b.stat.sigmaDeviation) - Math.abs(a.stat.sigmaDeviation))
    .slice(0, 4)
    .sort((a, b) => a.stat.sigmaDeviation - b.stat.sigmaDeviation);
  const soft = entries.filter((e) => band(e.stat.sigmaDeviation) === 'soft').length;
  const tough = entries.filter((e) => band(e.stat.sigmaDeviation) === 'tough').length;
  return (
    <div className="tv-strip">
      <div className="tv-strip-label">
        <b>{label}</b>
        <small>
          {entries.length} rows · <span className="tone-up">{soft} soft</span> ·{' '}
          <span className="tone-down">{tough} tough</span>
        </small>
      </div>
      <div className="tv-strip-axis">
        <span className="tv-band tv-band-tough" />
        <span className="tv-band tv-band-soft" />
        {[-2, -1, 0, 1, 2].map((t) => (
          <i
            key={t}
            className={`tv-tick${t === 0 ? ' tv-zero' : ''}`}
            style={{ left: `${xOf(t)}%` }}
          />
        ))}
        {entries.map((e) => (
          <button
            type="button"
            key={e.id}
            className={`tv-dot tv-${band(e.stat.sigmaDeviation)}${focus === e.id ? ' tv-focus' : ''}`}
            style={{ left: `${xOf(e.stat.sigmaDeviation)}%` }}
            title={`${e.name} · ${sigmaText(e.stat.sigmaDeviation)} · ${pctText(e.stat.percentVsLeagueAverage)}`}
            aria-label={e.name}
            onClick={() => onFocus(e.id)}
          />
        ))}
        {labelled.map((e, i) => (
          <span
            key={e.id}
            className={`tv-dot-label ${i % 2 ? 'tv-below' : 'tv-above'} tv-${band(e.stat.sigmaDeviation)}`}
            style={{ left: `${xOf(e.stat.sigmaDeviation)}%` }}
          >
            {e.short}
          </span>
        ))}
      </div>
    </div>
  );
}

function SigmaStrips({ team, players, market, windowKey, h }) {
  const entries = sheetEntries(team, windowKey, market, h);
  const [focus, setFocus] = useState(null);
  const bases = h.SHEET_BASES.filter((base) => entries.some((e) => e.base === base));
  const focused =
    entries.find((e) => e.id === focus) ||
    [...entries].sort((a, b) => b.stat.sigmaDeviation - a.stat.sigmaDeviation)[0];
  const leans = focused
    ? h.leansFor(players, focused.base, focused.group.sliceKey, focused.group.shotValue, market)
    : [];
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <Heading team={team} entries={entries} />
      <div className="tv-strip-scale" aria-hidden="true">
        <span />
        <div>
          {[-3, -2, -1, 0, 1, 2, 3].map((t) => (
            <i key={t} style={{ left: `${xOf(t)}%` }}>
              {t === 0 ? 'avg' : sigmaText(t)}
            </i>
          ))}
        </div>
      </div>
      <Strip entries={entries} label="Everything" focus={focused?.id} onFocus={setFocus} />
      <hr className="tv-rule" />
      {bases.map((base) => (
        <Strip
          key={base}
          entries={entries.filter((e) => e.base === base)}
          label={h.BASE_LABELS[base]}
          focus={focused?.id}
          onFocus={setFocus}
        />
      ))}
      {focused && (
        <div className="tv-focus-card">
          <small>{h.BASE_LABELS[focused.base]}</small>
          <b>{focused.name}</b>
          <span>
            <em className={focused.stat.sigmaDeviation >= 0 ? 'tone-up' : 'tone-down'}>
              {pctText(focused.stat.percentVsLeagueAverage)} vs league
            </em>{' '}
            · {sigmaText(focused.stat.sigmaDeviation)} · {focused.stat.allowedPer48.toFixed(1)} per
            48 · rank {focused.stat.rank} of 30
          </span>
          {leans.length > 0 && (
            <span className="tv-leans">
              Leans on it:{' '}
              {leans.slice(0, 4).map((l) => (
                <i key={l.player.id}>
                  {l.player.name} {Math.round(l.share.share * 100)}%
                </i>
              ))}
            </span>
          )}
          <small>Tap any dot to read it.</small>
        </div>
      )}
    </section>
  );
}

/* --------------------------- C: verdict ledger --------------------------- */

function Ledger({ team, players, market, windowKey, h }) {
  const entries = sheetEntries(team, windowKey, market, h).sort(
    (a, b) => b.stat.sigmaDeviation - a.stat.sigmaDeviation,
  );
  const columns = [
    {
      key: 'soft',
      title: `Where ${team.tricode} gives up`,
      sub: '≥ +1σ',
      items: entries.filter((e) => band(e.stat.sigmaDeviation) === 'soft'),
    },
    {
      key: 'avg',
      title: 'Around average',
      sub: 'within 1σ',
      items: entries.filter((e) => band(e.stat.sigmaDeviation) === 'avg'),
    },
    {
      key: 'tough',
      title: `Where ${team.tricode} takes away`,
      sub: '≤ −1σ',
      items: entries.filter((e) => band(e.stat.sigmaDeviation) === 'tough').reverse(),
    },
  ];
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <Heading team={team} entries={entries} />
      <div className="tv-ledger">
        {columns.map((col) => (
          <div key={col.key} className={`tv-ledger-col tv-ledger-${col.key}`}>
            <h3>
              {col.title}{' '}
              <small>
                {col.sub} · {col.items.length}
              </small>
            </h3>
            {col.items.length === 0 && <p className="tv-none">Nothing here.</p>}
            {col.items.map((e) => {
              const leans =
                col.key === 'soft'
                  ? h.leansFor(players, e.base, e.group.sliceKey, e.group.shotValue, market)
                  : [];
              return (
                <div key={e.id} className="tv-ledger-item" title={h.cellTitle(e.stat)}>
                  <div>
                    <b>{e.name}</b>
                    <small>{h.BASE_LABELS[e.base]}</small>
                    {leans.length > 0 && (
                      <small className="tv-ledger-leans">
                        {leans
                          .slice(0, 3)
                          .map(
                            (l) =>
                              `${l.player.name.split(' ').slice(-1)[0]} ${Math.round(l.share.share * 100)}%`,
                          )
                          .join(' · ')}
                      </small>
                    )}
                  </div>
                  <span className="tv-ledger-num">
                    <b className={e.stat.sigmaDeviation >= 0 ? 'tone-up' : 'tone-down'}>
                      {pctText(e.stat.percentVsLeagueAverage)}
                    </b>
                    <small>
                      {sigmaText(e.stat.sigmaDeviation)} · #{e.stat.rank}
                    </small>
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------- D: both defenses mirrored ---------------------- */

function Mirrored({ teams, game, market, windowKey, h, onTeam, defenseTeam }) {
  const away = teams.find((t) => t.teamId === game.away.teamId) || teams[0];
  const home = teams.find((t) => t.teamId === game.home.teamId) || teams[1];
  const left = sheetEntries(away, windowKey, market, h);
  const right = sheetEntries(home, windowKey, market, h);
  const ids = [...new Set([...left, ...right].map((e) => e.id))];
  const pairs = ids.map((id) => ({
    id,
    l: left.find((e) => e.id === id),
    r: right.find((e) => e.id === id),
  }));
  const bases = h.SHEET_BASES.filter((base) => pairs.some((p) => (p.l || p.r).base === base));
  const Bar = ({ e, side }) => {
    if (!e) return <div className={`tv-m-bar tv-m-${side}`} />;
    const s = e.stat.sigmaDeviation;
    const w = (clamp(Math.abs(s), 0, AXIS) / AXIS) * 100;
    return (
      <div className={`tv-m-bar tv-m-${side}`} title={h.cellTitle(e.stat)}>
        <span className="tv-m-track">
          <i
            className={s >= 0 ? 'tv-m-soft' : 'tv-m-tough'}
            style={{
              width: `${w / 2}%`,
              [s >= 0 ? (side === 'l' ? 'left' : 'right') : side === 'l' ? 'right' : 'left']: '50%',
            }}
          />
        </span>
        <b className={s >= 0 ? 'tone-up' : 'tone-down'}>{pctText(e.stat.percentVsLeagueAverage)}</b>
      </div>
    );
  };
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading tv-heading">
        <h2 id="defense-sheet-heading">
          Both defenses · {away.tricode} @ {home.tricode}
        </h2>
        <p>
          Every row for both teams. Bars grow toward the middle when a defense allows more than
          league average (soft), outward when it allows less.
        </p>
      </header>
      <div className="tv-m-teams">
        {[away, home].map((t, i) => (
          <button
            type="button"
            key={t.teamId}
            aria-pressed={t.teamId === defenseTeam.teamId}
            onClick={() => onTeam(t.teamId)}
            className={i ? 'tv-m-right' : ''}
          >
            What {t.tricode} allows
            <small>
              {(i ? right : left).filter((e) => e.stat.sigmaDeviation >= 1).length} soft ·{' '}
              {(i ? right : left).filter((e) => e.stat.sigmaDeviation <= -1).length} tough
            </small>
          </button>
        ))}
      </div>
      {bases.map((base) => (
        <section key={base} className="tv-m-base">
          <h3>{h.BASE_LABELS[base]}</h3>
          {pairs
            .filter((p) => (p.l || p.r).base === base)
            .sort(
              (a, b) =>
                Math.max(b.l?.stat.sigmaDeviation ?? -9, b.r?.stat.sigmaDeviation ?? -9) -
                Math.max(a.l?.stat.sigmaDeviation ?? -9, a.r?.stat.sigmaDeviation ?? -9),
            )
            .map((p) => (
              <div key={p.id} className="tv-m-row">
                <Bar e={p.l} side="l" />
                <span className="tv-m-name">{(p.l || p.r).name}</span>
                <Bar e={p.r} side="r" />
              </div>
            ))}
        </section>
      ))}
    </section>
  );
}

/* --------------------------- E: market matrix --------------------------- */

function MarketMatrix({
  teams,
  game,
  markets,
  market,
  windowKey,
  h,
  onTeam,
  onMarket,
  defenseTeam,
}) {
  const away = teams.find((t) => t.teamId === game.away.teamId) || teams[0];
  const home = teams.find((t) => t.teamId === game.home.teamId) || teams[1];
  const list = markets.filter((m) => m !== 'All');
  const summary = (team, m) => {
    const entries = sheetEntries(team, windowKey, m, h);
    if (!entries.length) return null;
    const mean = entries.reduce((sum, e) => sum + e.stat.sigmaDeviation, 0) / entries.length;
    return {
      mean,
      n: entries.length,
      soft: entries.filter((e) => e.stat.sigmaDeviation >= 1).length,
      tough: entries.filter((e) => e.stat.sigmaDeviation <= -1).length,
    };
  };
  const open = sheetEntries(defenseTeam, windowKey, market, h).sort(
    (a, b) => b.stat.sigmaDeviation - a.stat.sigmaDeviation,
  );
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading tv-heading">
        <h2 id="defense-sheet-heading">The whole matchup, by market</h2>
        <p>
          Each cell rolls up every Defense Sheet row tied to that market: the average σ, and how
          many rows sit past ±1σ. Tap a cell to open its rows.
        </p>
      </header>
      <div className="tv-x">
        <div className="tv-x-head">
          <span />
          {[away, home].map((t) => (
            <span key={t.teamId}>{t.tricode} allows</span>
          ))}
        </div>
        {list.map((m) => (
          <div key={m} className="tv-x-row">
            <b>{m}</b>
            {[away, home].map((t) => {
              const s = summary(t, m);
              const active = t.teamId === defenseTeam.teamId && m === market;
              return s ? (
                <button
                  type="button"
                  key={t.teamId}
                  className={`tv-x-cell${active ? ' tv-x-active' : ''}`}
                  style={{ background: heat(s.mean * 1.6) }}
                  onClick={() => {
                    onTeam(t.teamId);
                    onMarket(m);
                  }}
                >
                  <b>{sigmaText(s.mean)}</b>
                  <small>
                    <span className="tone-up">{s.soft}▲</span>{' '}
                    <span className="tone-down">{s.tough}▼</span> of {s.n}
                  </small>
                </button>
              ) : (
                <span key={t.teamId} className="tv-x-cell tv-empty">
                  —
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <h3 className="tv-x-open-title">
        {defenseTeam.tricode} · {market}: all {open.length} rows
      </h3>
      <div className="tv-x-open">
        {open.map((e) => {
          const s = e.stat.sigmaDeviation;
          return (
            <div key={e.id} className="tv-x-open-row" title={h.cellTitle(e.stat)}>
              <span>
                {e.name} <small>{h.BASE_LABELS[e.base]}</small>
              </span>
              <span className="tv-m-track tv-x-track">
                <i
                  className={s >= 0 ? 'tv-m-soft' : 'tv-m-tough'}
                  style={{
                    width: `${(clamp(Math.abs(s), 0, AXIS) / AXIS) * 50}%`,
                    [s >= 0 ? 'left' : 'right']: '50%',
                  }}
                />
              </span>
              <b className={s >= 0 ? 'tone-up' : 'tone-down'}>
                {pctText(e.stat.percentVsLeagueAverage)}
              </b>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function TotalView(props) {
  switch (props.variant) {
    case 'A':
      return <HeatGrid {...props} />;
    case 'B':
      return <SigmaStrips {...props} />;
    case 'C':
      return <Ledger {...props} />;
    case 'D':
      return <Mirrored {...props} />;
    case 'E':
      return <MarketMatrix {...props} />;
    default: {
      const Viz = VIZ_VARIANTS[props.variant] || PLAYER_VARIANTS[props.variant];
      return Viz ? <Viz {...props} /> : null;
    }
  }
}
