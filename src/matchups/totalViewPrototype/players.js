/*
 * PROTOTYPE — throwaway (branch prototype/matchup-total-view).
 * Player-first variants. One picture per data category, each showing both
 * halves of a Matchup Score at once: how much the player uses a slice (size)
 * and how much this defense allows there (colour). The shot zones keep the
 * court; assist locations reuse it; every other category becomes a diet bar,
 * a 100% bar of his usage coloured by the defense.
 */
import { useEffect, useRef, useState } from 'react';
import { formatScorePercent, sliceName } from '../displayConfig';
import { DivergingKey, ZONES, heatFill, pctText } from './viz';

const BASES = ['shotZones', 'assistLocations', 'playTypes', 'shotTypes', 'reboundTypes', 'traditional'];
const PLAYER_TITLES = {
  shotZones: 'Where he shoots',
  playTypes: 'How he gets his offense',
  shotTypes: 'What kind of shots',
  assistLocations: 'Where his assists are made',
  reboundTypes: 'Which rebounds he gets',
  traditional: 'Box score allowed',
};
const TEAM_TITLES = {
  shotZones: 'Shot zones',
  playTypes: 'Play types',
  shotTypes: 'Shot types',
  assistLocations: 'Assists by location',
  reboundTypes: 'Rebound types',
  traditional: 'Box score',
};
const UNITS = {
  shotZones: 'FGA',
  playTypes: 'possessions',
  shotTypes: 'FGA',
  assistLocations: 'assists',
  reboundTypes: 'rebounds',
};
const ASSIST_ZONE = {
  AtRimAssists: 'Restricted Area',
  ShortMidRangeAssists: 'In The Paint (Non-RA)',
  LongMidRangeAssists: 'Mid-Range',
  Corner3Assists: 'Corner 3',
  Arc3Assists: 'Above the Break 3',
};
const SHORT = {
  'Restricted Area': 'Rim',
  'In The Paint (Non-RA)': 'Paint',
  'Mid-Range': 'Mid-range',
  'Corner 3': 'Corner 3',
  'Above the Break 3': 'Above-break 3',
  PRBallHandler: 'P&R handler',
  PRRollMan: 'P&R roll',
  OffRebound: 'Putbacks',
  Spotup: 'Spot up',
  OffScreen: 'Off screen',
  Postup: 'Post up',
  Transition: 'Transition',
  Isolation: 'Iso',
  'Catch and Shoot': 'C&S',
  Pullups: 'Pull-up',
  'Less Than 10 ft': '<10 ft',
  AtRimAssists: 'Rim',
  ShortMidRangeAssists: 'Short mid',
  LongMidRangeAssists: 'Long mid',
  Corner3Assists: 'Corner 3',
  Arc3Assists: 'Above-break 3',
  DefTwoPtRebounds: 'DREB 2PT miss',
  DefThreePtRebounds: 'DREB 3PT miss',
  FTDefRebounds: 'DREB FT miss',
  OffTwoPtRebounds: 'OREB 2PT miss',
  OffThreePtRebounds: 'OREB 3PT miss',
  FTOffRebounds: 'OREB FT miss',
};
const shortName = (key, shotValue) =>
  `${SHORT[key] || sliceName(key)}${shotValue ? ` ${shotValue}s` : ''}`;
const fullName = (key, shotValue) => `${sliceName(key)}${shotValue ? ` ${shotValue}s` : ''}`;
const sharePct = (s) => `${Math.round(s * 100)}%`;
const lastName = (p) => p.name.split(' ').slice(-1)[0];
const RARE_SHOT = new Set(['Catch and Shoot 2', 'Less Than 10 ft 3']);

const scoreOf = (player, market, windowKey) => {
  const s = player.scores[market]?.[windowKey];
  if (!s) return null;
  if (s.blend === null && s.missingInputs.length > 0) return null;
  return s.blend ?? Object.values(s.components)[0] ?? null;
};
const componentsOf = (player, market, windowKey) =>
  player.scores[market]?.[windowKey]?.components || {};
// 'All' has no score of its own; the board reads points.
const scoringMarket = (market) => (market === 'All' ? 'PTS' : market);

const columnFor = (base, market) => {
  if (base === 'playTypes')
    return market === 'TOV'
      ? 'Turnovers forced'
      : ['FTA', 'FTM'].includes(market)
        ? 'FT trips allowed'
        : 'Points';
  if (base === 'shotZones' || base === 'shotTypes')
    return ['FGA', 'FG2A', 'FG3A'].includes(market) ? 'Attempts' : 'Makes';
  return 'Allowed';
};

const defenseStat = (team, base, sliceKey, shotValue, column, windowKey, h) => {
  const row = (team.defenseSheet[base] || []).find(
    (r) =>
      r.sliceKey === sliceKey &&
      r[windowKey] &&
      h.columnOf(r) === column &&
      (!shotValue || new RegExp(`^FG${shotValue}`).test(h.rowMeasure(r) || '')),
  );
  return row ? row[windowKey] : null;
};

const dietOf = (player, base, key, shotValue) => {
  const season = player?.dietShares?.[base]?.find((d) => d.key === key)?.season;
  if (!season) return null;
  return shotValue ? season.shotValues?.[shotValue] || null : season;
};
const leagueShare = (players, base, key, shotValue) => {
  for (const p of players) {
    const d = dietOf(p, base, key, shotValue);
    if (d && typeof d.leagueAverageShare === 'number') return d.leagueAverageShare;
  }
  return null;
};

/*
 * Every slice of one category: the defense's reading, plus a size. With a
 * player the size is his share; without one it is the league's typical share,
 * so the team view still weights a common play above a rare one.
 */
const slicesOf = ({ base, team, player, players, market, windowKey, h }) => {
  const keys = [...new Set((team.defenseSheet[base] || []).map((r) => r.sliceKey))].filter(
    (k) => k !== 'Assists',
  );
  const pairs =
    base === 'shotTypes'
      ? keys.flatMap((k) => ['2', '3'].map((v) => [k, v])).filter(([k, v]) => !RARE_SHOT.has(`${k} ${v}`))
      : keys.map((k) => [k, null]);
  return pairs
    .map(([key, shotValue]) => {
      const column = columnFor(base, market);
      const def =
        defenseStat(team, base, key, shotValue, column, windowKey, h) ||
        defenseStat(team, base, key, shotValue, base === 'playTypes' ? 'Points' : 'Makes', windowKey, h);
      const diet = player ? dietOf(player, base, key, shotValue) : null;
      const league = leagueShare(players, base, key, shotValue);
      const share = player ? diet?.share ?? 0 : league ?? 0;
      return {
        id: `${base}|${key}|${shotValue || ''}`,
        base,
        key,
        shotValue,
        column,
        def,
        diet,
        league,
        share,
        sigma: def?.sigmaDeviation ?? 0,
        // Usage × softness: what this slice adds to (or takes from) his score.
        pull: share * (def?.sigmaDeviation ?? 0),
        // Everyone with a share of this slice, most first: who it is for.
        users: players
          .map((p) => ({ p, d: dietOf(p, base, key, shotValue) }))
          .filter(({ d }) => d && d.share > 0)
          .sort((a, b) => b.d.share - a.d.share),
        leans: player
          ? []
          : players
              .map((p) => ({ p, d: dietOf(p, base, key, shotValue) }))
              .filter(({ d }) => d && d.sigmaDeviation !== null && d.sigmaDeviation >= 0.5 && d.volumePerGame >= 0.5)
              .sort((a, b) => b.d.sigmaDeviation - a.d.sigmaDeviation),
      };
    })
    .filter((s) => s.def);
};

function SliceTip({ s, team, player }) {
  const users = s.users || [];
  const top = users.slice(0, 6);
  if (player && !top.some(({ p }) => p.id === player.id)) {
    const mine = users.find(({ p }) => p.id === player.id);
    if (mine) top.push(mine);
  }
  const scale = Math.max(...top.map(({ d }) => d.share), s.league ?? 0, 0.01);
  return (
    <>
      <b className="tvp-tip-title">
        {fullName(s.key, s.shotValue)}
        {s.base !== 'traditional' && <small> · {s.column.toLowerCase()}</small>}
      </b>
      <span className="tvp-tip-def">
        <i style={{ background: heatFill(s.sigma) }} />
        {team.tricode} allows <b>{pctText(s.def.percentVsLeagueAverage)}</b> vs league · rank{' '}
        {s.def.rank}/30 · {s.def.allowedPer48.toFixed(1)} per 48
      </span>
      {top.length > 0 && (
        <div className="tvp-tip-users">
          <small>
            Who uses it · share of his {UNITS[s.base]}
            {s.league != null && <> · ┆ league {sharePct(s.league)}</>}
          </small>
          {top.map(({ p, d }) => {
            const high = d.sigmaDeviation !== null && d.sigmaDeviation >= 0.5;
            return (
              <div
                key={p.id}
                className={`tvp-tip-user${high ? ' tvp-tip-high' : ''}${player?.id === p.id ? ' tvp-tip-me' : ''}`}
              >
                <span>{lastName(p)}</span>
                <span className="tvp-tip-track">
                  <i style={{ width: `${(d.share / scale) * 100}%` }} />
                  {s.league != null && <em style={{ left: `${(s.league / scale) * 100}%` }} />}
                </span>
                <b>{sharePct(d.share)}</b>
                <small>{d.volumePerGame.toFixed(1)}/g</small>
              </div>
            );
          })}
        </div>
      )}
      {s.base !== 'traditional' && users.length === 0 && <small>No player here uses it.</small>}
    </>
  );
}

/*
 * A tooltip that follows the pointer. Its state lives in its own component so
 * moving the mouse re-renders only the tooltip, not the board under it.
 */
function useTip() {
  const setRef = useRef(() => {});
  const show = (content) => (e) => {
    const r = e?.currentTarget?.getBoundingClientRect?.();
    const x = e?.clientX || (r ? r.left + r.width / 2 : 0);
    const y = e?.clientY || (r ? r.bottom : 0);
    setRef.current({ content, x, y });
  };
  const bind = (content) => ({
    onMouseEnter: show(content),
    onMouseMove: show(content),
    onMouseLeave: () => setRef.current(null),
    onFocus: show(content),
    onBlur: () => setRef.current(null),
    onClick: show(content),
    tabIndex: 0,
  });
  return { bind, view: <FloatTip setRef={setRef} /> };
}

function FloatTip({ setRef }) {
  const [tip, setTip] = useState(null);
  useEffect(() => {
    setRef.current = setTip;
  }, [setRef]);
  if (!tip) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(300, vw - 16);
  const left = Math.max(8, Math.min(tip.x + 14, vw - width - 8));
  const below = tip.y < vh * 0.55;
  return (
    <div
      className="tvp-float"
      role="tooltip"
      style={{
        left,
        width,
        top: below ? tip.y + 16 : undefined,
        bottom: below ? undefined : vh - tip.y + 16,
      }}
    >
      {tip.content}
    </div>
  );
}

/* ------------------------------ the pictures ----------------------------- */

function CourtPicture({ slices, zoneOf, team, player, bind, focus, mini }) {
  const total = slices.reduce((t, s) => t + s.share, 0) || 1;
  const byZone = Object.fromEntries(slices.map((s) => [zoneOf(s.key), s]));
  return (
    <svg viewBox="-4 -4 508 478" className="tvp-court" role="img" aria-label="Court">
      {ZONES.map((z) => {
        const s = byZone[z.key];
        return (
          <path
            key={z.key}
            d={z.d}
            fill={s ? heatFill(s.sigma) : 'transparent'}
            stroke="var(--ct-line-strong)"
            strokeWidth="2"
            opacity={focus && s && !focus.has(s.id) ? 0.35 : 1}
            {...(s ? bind(<SliceTip s={s} team={team} player={player} />, s) : {})}
          />
        );
      })}
      <g pointerEvents="none">
        <circle cx="250" cy="52" r="7.5" fill="none" stroke="var(--ct-dim)" strokeWidth="2" />
        <line x1="220" y1="40" x2="280" y2="40" stroke="var(--ct-dim)" strokeWidth="3" />
      </g>
      {ZONES.map((z) => {
        const s = byZone[z.key];
        if (!s) return null;
        const corner = z.key === 'Corner 3';
        const share = s.share / total;
        const spots = corner ? [[15, 110], [485, 110]] : [z.label];
        const r = player
          ? Math.min(mini ? 75 : 44, Math.max(mini ? 12 : 5, Math.sqrt(corner ? share / 2 : share) * (mini ? 95 : 52)))
          : 0;
        return spots.map(([x, y], i) => (
          <g key={`${z.key}${i}`} pointerEvents="none">
            {player && share > 0 && (
              <circle cx={x} cy={y - 8} r={r} className="tvp-bubble" />
            )}
            {!mini && (!corner || i === 0) && (
              <text
                x={corner ? 15 : x}
                y={corner ? 175 : y}
                textAnchor={corner ? 'start' : 'middle'}
                className="tv-court-pct"
                fontSize={corner ? 15 : z.key === 'Restricted Area' ? 17 : 22}
              >
                {player ? sharePct(share) : pctText(s.def.percentVsLeagueAverage)}
              </text>
            )}
            {!mini && !corner && z.key !== 'Restricted Area' && (
              <text x={x} y={y + 20} textAnchor="middle" className="tv-court-sub">
                {player
                  ? `${shortName(s.key)} · ${pctText(s.def.percentVsLeagueAverage)}`
                  : `${shortName(s.key)} · #${s.def.rank}`}
              </text>
            )}
          </g>
        ));
      })}
    </svg>
  );
}

/* A 100% bar: width = usage, colour = what the defense allows there. */
function DietBar({ slices, team, player, bind, compact, focus }) {
  const shown = slices.filter((s) => s.share > 0.004).sort((a, b) => b.share - a.share);
  const total = shown.reduce((t, s) => t + s.share, 0) || 1;
  if (shown.length === 0)
    return <div className={`tvp-bar tvp-bar-empty${compact ? ' tvp-bar-compact' : ''}`}>no usage</div>;
  return (
    <div className={`tvp-bar${compact ? ' tvp-bar-compact' : ''}`}>
      {shown.map((s) => {
        const w = s.share / total;
        return (
          <div
            key={s.id}
            {...bind(<SliceTip s={s} team={team} player={player} />, s)}
            className="tvp-seg"
            style={{
              flexGrow: w,
              background: heatFill(s.sigma),
              opacity: focus && !focus.has(s.id) ? 0.35 : 1,
            }}
          >
            {!compact && w >= 0.07 && (
              <>
                <b>{shortName(s.key, s.shotValue)}</b>
                <small>
                  {sharePct(w)} · {pctText(s.def.percentVsLeagueAverage)}
                </small>
              </>
            )}
            {compact && w >= 0.3 && <small>{shortName(s.key, s.shotValue)}</small>}
          </div>
        );
      })}
    </div>
  );
}

function ReboundGrid({ slices, team, player, bind, focus }) {
  const total = slices.reduce((t, s) => t + s.share, 0) || 1;
  const order = [
    'DefTwoPtRebounds',
    'DefThreePtRebounds',
    'FTDefRebounds',
    'OffTwoPtRebounds',
    'OffThreePtRebounds',
    'FTOffRebounds',
  ];
  return (
    <div className="tvp-reb">
      <span />
      <small>off 2PT miss</small>
      <small>off 3PT miss</small>
      <small>off FT miss</small>
      {order.map((key, i) => {
        const s = slices.find((x) => x.key === key);
        return [
          i % 3 === 0 && <small key={`h${key}`}>{i === 0 ? 'Defensive' : 'Offensive'}</small>,
          s ? (
            <div
              key={key}
              {...bind(<SliceTip s={s} team={team} player={player} />, s)}
              className="tvp-reb-cell"
              style={{ background: heatFill(s.sigma), opacity: focus && !focus.has(s.id) ? 0.35 : 1 }}
            >
              <b>{player ? sharePct(s.share / total) : pctText(s.def.percentVsLeagueAverage)}</b>
              <small>{player ? pctText(s.def.percentVsLeagueAverage) : `#${s.def.rank}`}</small>
            </div>
          ) : (
            <div key={key} className="tvp-reb-cell" />
          ),
        ];
      })}
    </div>
  );
}

function BoxChips({ slices, team, market, bind }) {
  const shown = slices.filter(
    (s) => market === 'All' || (team.defenseSheet.traditional.find((r) => r.sliceKey === s.key)?.markets || []).includes(market),
  );
  return (
    <div className="tvp-chips">
      {shown.map((s) => (
        <span
          key={s.id}
          {...bind(<SliceTip s={s} team={team} />)}
          className="tvp-chip"
          style={{ background: heatFill(s.sigma) }}
        >
          {sliceName(s.key)} <b>{pctText(s.def.percentVsLeagueAverage)}</b>
        </span>
      ))}
    </div>
  );
}

function Picture({ base, slices, team, player, market, bind, focus }) {
  if (base === 'shotZones')
    return <CourtPicture {...{ slices, team, player, bind, focus }} zoneOf={(k) => k} />;
  if (base === 'assistLocations')
    return <CourtPicture {...{ slices, team, player, bind, focus }} zoneOf={(k) => ASSIST_ZONE[k]} />;
  if (base === 'reboundTypes') return <ReboundGrid {...{ slices, team, player, bind, focus }} />;
  if (base === 'traditional') return <BoxChips {...{ slices, team, market, bind }} />;
  return <DietBar {...{ slices, team, player, bind, focus }} />;
}

/* --------------------------- one player's map ---------------------------- */

const basesFor = (player, market, windowKey) => {
  const comps = componentsOf(player, scoringMarket(market), windowKey);
  const used = Object.keys(comps).filter((b) => BASES.includes(b));
  return used.length
    ? used.sort((a, b) => Math.abs(comps[b].value) - Math.abs(comps[a].value))
    : BASES;
};

function Drivers({ all, player }) {
  const ranked = all.filter((s) => s.base !== 'traditional' && s.diet);
  const up = [...ranked].sort((a, b) => b.pull - a.pull).filter((s) => s.pull > 0.02).slice(0, 3);
  const down = [...ranked].sort((a, b) => a.pull - b.pull).filter((s) => s.pull < -0.02).slice(0, 2);
  const line = (s) => (
    <li key={s.id}>
      <b>{fullName(s.key, s.shotValue)}</b> — {sharePct(s.share)} of his {UNITS[s.base]}, allows{' '}
      {pctText(s.def.percentVsLeagueAverage)}
    </li>
  );
  return (
    <div className="tvp-drivers">
      <div>
        <h4 className="tone-up">Working for {lastName(player)}</h4>
        <ul>{up.length ? up.map(line) : <li>Nothing he leans on is soft.</li>}</ul>
      </div>
      <div>
        <h4 className="tone-down">Working against</h4>
        <ul>{down.length ? down.map(line) : <li>Nothing he leans on is tough.</li>}</ul>
      </div>
    </div>
  );
}

function PlayerMap({ player, team, players, market, windowKey, h, bind }) {
  const m = scoringMarket(market);
  const score = scoreOf(player, m, windowKey);
  const comps = componentsOf(player, m, windowKey);
  const bases = basesFor(player, market, windowKey);
  const all = bases.flatMap((base) =>
    slicesOf({ base, team, player, players, market: m, windowKey, h }),
  );
  return (
    <div className="tvp-map">
      <header className="tvp-map-head">
        <div>
          <h3>{player.name}</h3>
          <p>
            {m} vs {team.tricode} · size = how much he uses it · colour = what {team.tricode}{' '}
            allows there
          </p>
        </div>
        {score && <ScoreChip score={score} big />}
      </header>
      <Drivers all={all} player={player} />
      <div className="tvp-grid">
        {bases.map((base) => {
          const slices = all.filter((s) => s.base === base);
          if (!slices.length) return null;
          return (
            <section key={base} className={`tvp-panel tvp-panel-${base}`}>
              <h4>
                {PLAYER_TITLES[base]}
                {comps[base] && (
                  <span className={comps[base].value >= 0 ? 'tone-up' : 'tone-down'}>
                    {formatScorePercent(comps[base].value)} to score
                  </span>
                )}
              </h4>
              <Picture {...{ base, slices, team, player, market, bind }} />
            </section>
          );
        })}
      </div>
    </div>
  );
}

function ScoreChip({ score, big }) {
  const v = score.value;
  return (
    <span
      className={`tvp-score${big ? ' tvp-score-big' : ''}`}
      style={{ background: heatFill(v * 12) }}
      title={`Matchup Score ${formatScorePercent(v)}${score.thin ? ' · thin sample' : ''}`}
    >
      {formatScorePercent(v)}
    </span>
  );
}

const ranked = (players, market, windowKey) =>
  players
    .map((p) => ({ p, score: scoreOf(p, scoringMarket(market), windowKey) }))
    .filter((x) => x.score)
    .sort((a, b) => b.score.value - a.score.value);

function Frame({ title, sub, children, team, onTeam, teams }) {
  const offense = teams.find((t) => t.teamId !== team.teamId);
  return (
    <section className="defense-sheet tv" aria-labelledby="defense-sheet-heading">
      <header className="sheet-heading tv-heading tvp-heading">
        <div>
          <h2 id="defense-sheet-heading">{title}</h2>
          <p>{sub}</p>
        </div>
        <button type="button" className="tvp-swap" onClick={() => onTeam(offense.teamId)}>
          ⇄ {team.tricode} players vs {offense.tricode} defense
        </button>
      </header>
      <div className="tv-viz-controls">
        <DivergingKey />
      </div>
      {children}
    </section>
  );
}

/* -------------------------- J: player lens ------------------------------- */

function PlayerLens(props) {
  const { team, players, market, windowKey, h } = props;
  const tip = useTip();
  const list = ranked(players, market, windowKey);
  const [pick, setPick] = useState(null);
  const chosen = list.find((x) => x.p.id === pick)?.p || list[0]?.p;
  const offense = props.teams.find((t) => t.teamId !== team.teamId).tricode;
  return (
    <Frame
      {...props}
      title={`Who to target vs ${team.tricode}`}
      sub={`${offense} players ranked by ${scoringMarket(market)} Matchup Score. Pick one to see why, across every category.`}
    >
      <div className="tvp-lens">
        <ol className="tvp-list">
          {list.map(({ p, score }) => {
            const top = basesFor(p, market, windowKey).flatMap((base) =>
              base === 'traditional'
                ? []
                : slicesOf({ base, team, player: p, players, market: scoringMarket(market), windowKey, h }),
            ).sort((a, b) => Math.abs(b.pull) - Math.abs(a.pull))[0];
            return (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={chosen?.id === p.id}
                  onClick={() => setPick(p.id)}
                >
                  <span className="tvp-list-name">
                    <b>{p.name}</b>
                    {top && (
                      <small>
                        {top.pull >= 0 ? '▲' : '▼'} {shortName(top.key, top.shotValue)}{' '}
                        {pctText(top.def.percentVsLeagueAverage)}
                      </small>
                    )}
                  </span>
                  <ScoreChip score={score} />
                </button>
              </li>
            );
          })}
        </ol>
        {chosen ? (
          <PlayerMap player={chosen} {...props} bind={tip.bind} />
        ) : (
          <p className="honest-empty">No player has a {market} Matchup Score.</p>
        )}
      </div>
      {tip.view}
    </Frame>
  );
}

/* -------------------------- K: matchup board ----------------------------- */

function MatchupBoard(props) {
  const { team, players, market, windowKey, h } = props;
  const tip = useTip();
  const list = ranked(players, market, windowKey);
  const [open, setOpen] = useState(null);
  const m = scoringMarket(market);
  const bases = BASES.filter(
    (b) => b !== 'traditional' && list.some(({ p }) => componentsOf(p, m, windowKey)[b]),
  );
  const cols = bases.length ? bases : BASES.filter((b) => b !== 'traditional');
  return (
    <Frame
      {...props}
      title={`Every ${props.teams.find((t) => t.teamId !== team.teamId).tricode} player vs ${team.tricode}, every category`}
      sub={`One row per player, best ${m} Matchup Score first. Each bar is his usage, coloured by what ${team.tricode} allows. Tap a row for the full map.`}
    >
      <div className="tvp-board-wrap">
        <div className="tvp-board" style={{ '--cols': cols.length }}>
          <div className="tvp-board-head">
            <span>Player</span>
            <span>{m}</span>
            {cols.map((b) => (
              <span key={b}>{TEAM_TITLES[b]}</span>
            ))}
          </div>
          {list.map(({ p, score }) => {
            const comps = componentsOf(p, m, windowKey);
            return [
              <button
                type="button"
                key={p.id}
                className={`tvp-board-row${open === p.id ? ' tvp-open' : ''}`}
                onClick={() => setOpen(open === p.id ? null : p.id)}
              >
                <b>{p.name}</b>
                <ScoreChip score={score} />
                {cols.map((base) => (
                  <span key={base} className="tvp-board-cell">
                    <DietBar
                      compact
                      slices={slicesOf({ base, team, player: p, players, market: m, windowKey, h })}
                      team={team}
                      player={p}
                      bind={tip.bind}
                    />
                    {comps[base] && (
                      <small className={comps[base].value >= 0 ? 'tone-up' : 'tone-down'}>
                        {formatScorePercent(comps[base].value)}
                      </small>
                    )}
                  </span>
                ))}
              </button>,
              open === p.id && (
                <div key={`${p.id}-map`} className="tvp-board-open">
                  <PlayerMap player={p} {...props} bind={tip.bind} />
                </div>
              ),
            ];
          })}
        </div>
      </div>
      {tip.view}
    </Frame>
  );
}

/* --------------------- L: defense map, every category -------------------- */

function DefenseMap(props) {
  const { team, players, market, windowKey, h } = props;
  const tip = useTip();
  const [pick, setPick] = useState(null);
  const player = players.find((p) => p.id === pick) || null;
  const m = scoringMarket(market);
  const list = ranked(players, market, windowKey);
  return (
    <Frame
      {...props}
      title={`${team.tricode}'s defense, every category`}
      sub={
        player
          ? `Overlaying ${player.name}: size = his usage, colour = what ${team.tricode} allows.`
          : `Colour = what ${team.tricode} allows. Bars are sized by how often a typical player uses each slice. Pick a player to overlay his usage.`
      }
    >
      <div className="tvp-chooser" role="group" aria-label="Overlay a player">
        <button type="button" aria-pressed={!player} onClick={() => setPick(null)}>
          Defense only
        </button>
        {list.map(({ p, score }) => (
          <button
            type="button"
            key={p.id}
            aria-pressed={player?.id === p.id}
            onClick={() => setPick(p.id)}
          >
            {lastName(p)} <ScoreChip score={score} />
          </button>
        ))}
      </div>
      {player ? (
        <PlayerMap player={player} {...props} market={m} bind={tip.bind} />
      ) : (
        <div className="tvp-grid">
          {BASES.map((base) => {
            const slices = slicesOf({ base, team, player: null, players, market: m, windowKey, h });
            if (!slices.length) return null;
            const soft = [...slices].sort((a, b) => b.sigma - a.sigma)[0];
            return (
              <section key={base} className={`tvp-panel tvp-panel-${base}`}>
                <h4>
                  {TEAM_TITLES[base]}
                  {soft && soft.sigma >= 0.5 && (
                    <span className="tone-up">
                      softest: {shortName(soft.key, soft.shotValue)}{' '}
                      {pctText(soft.def.percentVsLeagueAverage)}
                    </span>
                  )}
                </h4>
                <Picture base={base} slices={slices} team={team} player={null} market="All" bind={tip.bind} />
                {base !== 'traditional' && (
                  <p className="tvp-leans">
                    {slices
                      .filter((s) => s.sigma >= 0.75 && s.leans.length)
                      .sort((a, b) => b.sigma - a.sigma)
                      .slice(0, 3)
                      .map((s) => (
                        <span key={s.id}>
                          <b>{shortName(s.key, s.shotValue)}</b> →{' '}
                          {s.leans
                            .slice(0, 3)
                            .map(({ p }) => lastName(p))
                            .join(', ')}
                        </span>
                      ))}
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
      {tip.view}
    </Frame>
  );
}

/* ------------- M: team defense on top, every player under it ------------- */

const BOARD_BASES = ['shotZones', 'playTypes', 'shotTypes', 'assistLocations', 'reboundTypes'];

/* Box score as a diverging bar per stat: right = allows more. */
function BoxBars({ slices, team, bind }) {
  return (
    <div className="tvm-box">
      {[...slices]
        .sort((a, b) => b.sigma - a.sigma)
        .map((s) => {
          const w = (Math.min(Math.abs(s.sigma), 2.5) / 2.5) * 50;
          return (
            <div key={s.id} className="tvm-box-row" {...bind(<SliceTip s={s} team={team} />)}>
              <span>{sliceName(s.key)}</span>
              <span className="tvm-box-track">
                <i
                  style={{
                    width: `${w}%`,
                    [s.sigma >= 0 ? 'left' : 'right']: '50%',
                    background: heatFill(s.sigma >= 0 ? 2.5 : -2.5),
                  }}
                />
              </span>
              <b className={s.sigma >= 0 ? 'tone-up' : 'tone-down'}>
                {pctText(s.def.percentVsLeagueAverage)}
              </b>
            </div>
          );
        })}
    </div>
  );
}

function TeamBoard(props) {
  const { team, players, market, windowKey, h, teams } = props;
  const tip = useTip();
  const [open, setOpen] = useState(null);
  const [spot, setSpot] = useState(null);
  const m = scoringMarket(market);
  const offense = teams.find((t) => t.teamId !== team.teamId);
  const list = ranked(players, market, windowKey);
  const inScore = new Set(
    list.flatMap(({ p }) => Object.keys(componentsOf(p, m, windowKey))),
  );
  const teamSlices = Object.fromEntries(
    BOARD_BASES.map((base) => [base, slicesOf({ base, team, player: null, players, market: m, windowKey, h })]),
  );
  const box = slicesOf({ base: 'traditional', team, player: null, players, market: 'All', windowKey, h });
  const everything = BOARD_BASES.flatMap((b) => teamSlices[b]);
  // Only the picked spot's own category dims; the rest stay readable.
  const focusFor = (base) => (spot && spot.startsWith(`${base}|`) ? new Set([spot]) : null);
  const usesSpot = (p) => {
    if (!spot) return null;
    const s = everything.find((x) => x.id === spot);
    return dietOf(p, s.base, s.key, s.shotValue);
  };
  const rows = spot
    ? [...list].sort((a, b) => (usesSpot(b.p)?.share ?? 0) - (usesSpot(a.p)?.share ?? 0))
    : list;
  const spotSlice = spot && everything.find((x) => x.id === spot);
  // A tap on any shape up top reads it and picks it as the spot.
  const pick = (content, s) => ({
    ...tip.bind(content),
    onClick: (e) => {
      tip.bind(content).onClick(e);
      if (s && s.base !== 'traditional') setSpot(spot === s.id ? null : s.id);
    },
  });
  return (
    <Frame
      {...props}
      title={`${offense.tricode} vs ${team.tricode}'s defense`}
      sub={`Top: ${team.tricode}'s defense in every category (green = allows more). Below: every ${offense.tricode} player's usage in the same categories. Tap any zone or segment to see who uses it.`}
    >
      <div className="tvm-viz">
        {['shotZones', 'assistLocations', 'reboundTypes', 'playTypes', 'shotTypes'].map((base) => {
          const slices = teamSlices[base];
          const top = [...slices].sort((x, y) => y.sigma - x.sigma)[0];
          return (
            <section key={base} className={`tvp-panel tvm-panel-${base}${inScore.has(base) ? '' : ' tvm-panel-out'}`}>
              <h4>
                {TEAM_TITLES[base]}
                {top && top.sigma >= 0.5 && (
                  <span className="tone-up">
                    softest: {shortName(top.key, top.shotValue)} {pctText(top.def.percentVsLeagueAverage)}
                  </span>
                )}
              </h4>
              <Picture base={base} slices={slices} team={team} player={null} market="All" bind={pick} focus={focusFor(base)} />
            </section>
          );
        })}
        <section className="tvp-panel tvm-panel-box">
          <h4>Box score allowed</h4>
          <BoxBars slices={box} team={team} bind={tip.bind} />
        </section>
      </div>
      {spotSlice && (
        <p className="tvm-spot-note">
          Sorted by who uses <b>{fullName(spotSlice.key, spotSlice.shotValue)}</b> most ·{' '}
          <button type="button" className="tvp-swap" onClick={() => setSpot(null)}>
            clear
          </button>
        </p>
      )}
      <div className="tvp-board-wrap">
        <div className="tvp-board tvm-board" style={{ '--cols': BOARD_BASES.length }}>
          <div className="tvp-board-head">
            <span>Player</span>
            <span>{m}</span>
            {BOARD_BASES.map((b) => (
              <span key={b} className={inScore.has(b) ? 'tvm-in' : 'tvm-out'}>
                {TEAM_TITLES[b]}
                {inScore.has(b) && <i> · in {m}</i>}
              </span>
            ))}
          </div>
          <div className="tvp-board-row tvm-team-row">
            <span className="tvm-team-name">
              <b>{team.tricode} defense</b>
              <small>typical player's usage</small>
            </span>
            <span />
            {BOARD_BASES.map((base) => (
              <span key={base} className={`tvp-board-cell ${inScore.has(base) ? '' : 'tvm-dim'}`}>
                <DietBar compact slices={teamSlices[base]} team={team} player={null} bind={tip.bind} focus={focusFor(base)} />
              </span>
            ))}
          </div>
          {rows.map(({ p, score }) => {
            const comps = componentsOf(p, m, windowKey);
            const use = usesSpot(p);
            return [
              <button
                type="button"
                key={p.id}
                className={`tvp-board-row${open === p.id ? ' tvp-open' : ''}`}
                onClick={() => setOpen(open === p.id ? null : p.id)}
              >
                <span className="tvm-team-name">
                  <b>{p.name}</b>
                  {use && <small>{sharePct(use.share)} of his {UNITS[spotSlice.base]}</small>}
                </span>
                <ScoreChip score={score} />
                {BOARD_BASES.map((base) => (
                  <span key={base} className={`tvp-board-cell ${inScore.has(base) ? '' : 'tvm-dim'}`}>
                    <DietBar
                      compact
                      slices={slicesOf({ base, team, player: p, players, market: m, windowKey, h })}
                      team={team}
                      player={p}
                      bind={tip.bind}
                      focus={focusFor(base)}
                    />
                    {comps[base] && (
                      <small className={comps[base].value >= 0 ? 'tone-up' : 'tone-down'}>
                        {formatScorePercent(comps[base].value)}
                      </small>
                    )}
                  </span>
                ))}
              </button>,
              open === p.id && (
                <div key={`${p.id}-map`} className="tvp-board-open">
                  <PlayerMap player={p} {...props} bind={tip.bind} />
                </div>
              ),
            ];
          })}
        </div>
      </div>
      {tip.view}
    </Frame>
  );
}

/* ------------------- shared for N–R: every slice, team-level ------------------- */

const teamSlicesAll = ({ team, players, market, windowKey, h }) =>
  BOARD_BASES.flatMap((base) =>
    slicesOf({ base, team, player: null, players, market: scoringMarket(market), windowKey, h }),
  );
const playerSlice = (s, p) => ({ ...s, diet: dietOf(p, s.base, s.key, s.shotValue), share: dietOf(p, s.base, s.key, s.shotValue)?.share ?? 0 });
const MiniPicture = ({ s, p, props, bind }) => {
  const { team, players, market, windowKey, h } = props;
  const slices = slicesOf({ base: s.base, team, player: p, players, market: scoringMarket(market), windowKey, h });
  const focus = new Set([s.id]);
  if (s.base === 'shotZones' || s.base === 'assistLocations')
    return (
      <CourtPicture
        mini
        slices={slices}
        team={team}
        player={p}
        bind={bind}
        focus={focus}
        zoneOf={s.base === 'shotZones' ? (k) => k : (k) => ASSIST_ZONE[k]}
      />
    );
  return <DietBar compact slices={slices} team={team} player={p} bind={bind} focus={focus} />;
};

/* --------------------- N: tonight's spots, as a feed --------------------- */

function SpotFeed(props) {
  const { players, market, windowKey, team, teams } = props;
  const tip = useTip();
  const offense = teams.find((t) => t.teamId !== team.teamId);
  const scores = Object.fromEntries(ranked(players, market, windowKey).map(({ p, score }) => [p.id, score]));
  const pairs = teamSlicesAll(props).flatMap((s) =>
    s.users
      .filter(({ d }) => d.volumePerGame >= 0.5 && d.sigmaDeviation !== null && d.sigmaDeviation >= 0)
      .map(({ p, d }) => ({ s, p, d, value: d.share * s.sigma })),
  );
  const best = [...pairs].sort((a, b) => b.value - a.value).slice(0, 12);
  const worst = [...pairs].sort((a, b) => a.value - b.value).slice(0, 6);
  const card = ({ s, p, d }) => (
    <article key={`${s.id}${p.id}`} className={`tvn-card ${s.sigma >= 0 ? 'tvn-up' : 'tvn-down'}`}>
      <header>
        <b>{p.name}</b>
        {scores[p.id] && <ScoreChip score={scores[p.id]} />}
      </header>
      <h4>
        {fullName(s.key, s.shotValue)} <small>{TEAM_TITLES[s.base]}</small>
      </h4>
      <div className="tvn-pic">
        <MiniPicture s={s} p={p} props={props} bind={tip.bind} />
      </div>
      <dl>
        <div>
          <dt>He uses it</dt>
          <dd>
            {sharePct(d.share)} <small>league {s.league != null ? sharePct(s.league) : '—'}</small>
          </dd>
        </div>
        <div>
          <dt>{team.tricode} allows</dt>
          <dd className={s.sigma >= 0 ? 'tone-up' : 'tone-down'}>
            {pctText(s.def.percentVsLeagueAverage)} <small>rank {s.def.rank}</small>
          </dd>
        </div>
      </dl>
    </article>
  );
  return (
    <Frame
      {...props}
      title={`Tonight's spots: ${offense.tricode} vs ${team.tricode}`}
      sub={`Each card is one player × one thing he leans on, ranked by how much he uses it × how soft ${team.tricode} is there.`}
    >
      <h3 className="tvn-h tone-up">Target</h3>
      <div className="tvn-grid">{best.map(card)}</div>
      <h3 className="tvn-h tone-down">Fade</h3>
      <div className="tvn-grid">{worst.map(card)}</div>
      {tip.view}
    </Frame>
  );
}

/* ----------------- P: one category at a time, player matrix ----------------- */

function CategoryExplorer(props) {
  const { team, players, market, windowKey, h, teams } = props;
  const tip = useTip();
  const m = scoringMarket(market);
  const list = ranked(players, market, windowKey);
  const inScore = new Set(list.flatMap(({ p }) => Object.keys(componentsOf(p, m, windowKey))));
  const [base, setBase] = useState(null);
  const active = base || BOARD_BASES.find((b) => inScore.has(b)) || 'shotZones';
  const slices = slicesOf({ base: active, team, player: null, players, market: m, windowKey, h }).sort(
    (a, b) => b.sigma - a.sigma,
  );
  const offense = teams.find((t) => t.teamId !== team.teamId);
  return (
    <Frame
      {...props}
      title={`${offense.tricode} vs ${team.tricode}, one category at a time`}
      sub={`Columns are ${team.tricode}'s defense, softest first. Each cell is how much that player uses it; the brighter the cell, the more he uses a spot ${team.tricode} gives up (or takes away).`}
    >
      <div className="tvp-chooser" role="tablist">
        {BOARD_BASES.map((b) => (
          <button key={b} type="button" aria-pressed={b === active} onClick={() => setBase(b)}>
            {TEAM_TITLES[b]}
            {inScore.has(b) && <small className="tvq-in">in {m}</small>}
          </button>
        ))}
      </div>
      <div className="tvq-layout">
        <section className="tvp-panel">
          <h4>{team.tricode} defense</h4>
          <Picture base={active} slices={slices} team={team} player={null} market="All" bind={tip.bind} />
        </section>
        <div className="tvp-board-wrap">
          <table className="tvq-table">
            <thead>
              <tr>
                <th>Player</th>
                <th>{m}</th>
                {slices.map((s) => (
                  <th key={s.id} style={{ background: heatFill(s.sigma) }} {...tip.bind(<SliceTip s={s} team={team} />)}>
                    <span>{shortName(s.key, s.shotValue)}</span>
                    <b>{pctText(s.def.percentVsLeagueAverage)}</b>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map(({ p, score }) => (
                <tr key={p.id}>
                  <th>{p.name}</th>
                  <td>
                    <ScoreChip score={score} />
                  </td>
                  {slices.map((s) => {
                    const d = dietOf(p, s.base, s.key, s.shotValue);
                    const max = Math.max(...s.users.map((u) => u.d.share), 0.01);
                    const weight = d ? d.share / max : 0;
                    const high = d && d.sigmaDeviation !== null && d.sigmaDeviation >= 0.5;
                    return (
                      <td
                        key={s.id}
                        {...tip.bind(<SliceTip s={playerSlice(s, p)} team={team} player={p} />)}
                        className={high ? 'tvq-high' : ''}
                        style={{
                          background: `color-mix(in srgb, ${heatFill(s.sigma)} ${Math.round(weight * 100)}%, transparent)`,
                        }}
                      >
                        {d && d.share >= 0.005 ? sharePct(d.share) : ''}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {tip.view}
    </Frame>
  );
}

/* ------------- Q: one card per player, his picture at a glance ------------- */

function PlayerCards(props) {
  const { team, players, market, windowKey, h, teams } = props;
  const tip = useTip();
  const m = scoringMarket(market);
  const offense = teams.find((t) => t.teamId !== team.teamId);
  return (
    <Frame
      {...props}
      title={`Every ${offense.tricode} player vs ${team.tricode}`}
      sub={`One card per player, best ${m} Matchup Score first. Court bubbles = where he shoots, bars = how he plays; colour = what ${team.tricode} allows.`}
    >
      <div className="tvr-grid">
        {ranked(players, market, windowKey).map(({ p, score }) => {
          const zones = slicesOf({ base: 'shotZones', team, player: p, players, market: m, windowKey, h });
          const bars = ['playTypes', 'shotTypes', 'assistLocations', 'reboundTypes'].map((base) => ({
            base,
            slices: slicesOf({ base, team, player: p, players, market: m, windowKey, h }),
          }));
          const all = [...zones, ...bars.flatMap((b) => b.slices)].filter((s) => s.diet);
          const top = [...all].sort((a, b) => b.pull - a.pull)[0];
          const low = [...all].sort((a, b) => a.pull - b.pull)[0];
          return (
            <article key={p.id} className="tvr-card">
              <header>
                <b>{p.name}</b>
                <ScoreChip score={score} />
              </header>
              <div className="tvr-body">
                <CourtPicture slices={zones} team={team} player={p} bind={tip.bind} zoneOf={(k) => k} mini />
                <div className="tvr-bars">
                  {bars.map(({ base, slices }) => (
                    <div key={base}>
                      <small>{TEAM_TITLES[base]}</small>
                      <DietBar compact slices={slices} team={team} player={p} bind={tip.bind} />
                    </div>
                  ))}
                </div>
              </div>
              <p>
                {top && top.pull > 0.01 && (
                  <span className="tone-up">
                    ▲ {shortName(top.key, top.shotValue)} {sharePct(top.share)} · {pctText(top.def.percentVsLeagueAverage)}
                  </span>
                )}
                {low && low.pull < -0.01 && (
                  <span className="tone-down">
                    ▼ {shortName(low.key, low.shotValue)} {sharePct(low.share)} · {pctText(low.def.percentVsLeagueAverage)}
                  </span>
                )}
              </p>
            </article>
          );
        })}
      </div>
      {tip.view}
    </Frame>
  );
}

/* --------------- R: spots × players bubble matrix, one chart --------------- */

function BubbleMatrix(props) {
  const { team, players, market, windowKey, teams } = props;
  const tip = useTip();
  const [all, setAll] = useState(false);
  const offense = teams.find((t) => t.teamId !== team.teamId);
  const list = ranked(players, market, windowKey).slice(0, 12);
  const rows = teamSlicesAll(props)
    .filter((s) => all || Math.abs(s.sigma) >= 0.6)
    .filter((s) => s.users.some(({ d }) => d.share >= 0.05))
    .sort((a, b) => b.sigma - a.sigma);
  const L = 190;
  const B = 90;
  const CW = 46;
  const RH = 30;
  const W = L + B + list.length * CW + 10;
  const H = 70 + rows.length * RH;
  return (
    <Frame
      {...props}
      title={`Where ${team.tricode} is soft × who on ${offense.tricode} goes there`}
      sub={`Rows: ${team.tricode}'s defense, softest at top. Columns: ${offense.tricode} players by Matchup Score. Bubble = how much he uses it; a ring = more than the league.`}
    >
      <div className="tvp-chooser">
        <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>
          Clear soft / tough spots
        </button>
        <button type="button" aria-pressed={all} onClick={() => setAll(true)}>
          Every spot
        </button>
      </div>
      <div className="tvp-board-wrap">
        <svg viewBox={`0 0 ${W} ${H}`} width={W} className="tvs-svg" role="img" aria-label="Spots by players">
          {list.map(({ p }, i) => (
            <g key={p.id} transform={`translate(${L + B + i * CW + CW / 2}, 60)`}>
              <text transform="rotate(-40)" className="tvs-name">{lastName(p)}</text>
            </g>
          ))}
          {rows.map((s, r) => {
            const y = 70 + r * RH + RH / 2;
            const w = (Math.min(Math.abs(s.sigma), 2.5) / 2.5) * (B / 2 - 4);
            return (
              <g key={s.id}>
                {r % 2 === 0 && <rect x="0" y={y - RH / 2} width={W} height={RH} className="tvs-band" />}
                <text x={L - 8} y={y + 4} textAnchor="end" className="tvs-row" {...tip.bind(<SliceTip s={s} team={team} />)}>
                  {shortName(s.key, s.shotValue)} <tspan className="tvs-cat">{TEAM_TITLES[s.base].split(' ')[0]}</tspan>
                </text>
                <line x1={L + B / 2} x2={L + B / 2} y1={y - RH / 2} y2={y + RH / 2} className="tvs-axis" />
                <rect
                  x={s.sigma >= 0 ? L + B / 2 : L + B / 2 - w}
                  y={y - 6}
                  width={w}
                  height={12}
                  rx="2"
                  fill={heatFill(s.sigma >= 0 ? 2.5 : -2.5)}
                />
                <text x={s.sigma >= 0 ? L + B / 2 - 4 : L + B / 2 + 4} y={y + 4} textAnchor={s.sigma >= 0 ? 'end' : 'start'} className="tvs-pct">
                  {pctText(s.def.percentVsLeagueAverage)}
                </text>
                {list.map(({ p }, i) => {
                  const d = dietOf(p, s.base, s.key, s.shotValue);
                  if (!d || d.share < 0.01) return null;
                  const rad = Math.max(2.5, Math.sqrt(d.share) * 17);
                  const high = d.sigmaDeviation !== null && d.sigmaDeviation >= 0.5;
                  return (
                    <circle
                      key={p.id}
                      cx={L + B + i * CW + CW / 2}
                      cy={y}
                      r={rad}
                      fill={heatFill(s.sigma)}
                      stroke={high ? 'var(--ct-text)' : 'var(--ct-line-strong)'}
                      strokeWidth={high ? 2 : 1}
                      {...tip.bind(<SliceTip s={playerSlice(s, p)} team={team} player={p} />)}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      {tip.view}
    </Frame>
  );
}

export const PLAYER_VARIANTS = {
  J: PlayerLens,
  K: MatchupBoard,
  L: DefenseMap,
  M: TeamBoard,
  N: SpotFeed,
  P: CategoryExplorer,
  Q: PlayerCards,
  R: BubbleMatrix,
};

