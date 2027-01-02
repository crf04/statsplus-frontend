// The slate (/matchups): a narrow rail of compact game cards by tip time; the
// chosen game's preview fills the right: both defenses' biggest funnels at the
// chosen σ, its Target fits folded, the posted Points lines, and Open game.
// Phone: the rail becomes a row of game chips above the preview.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatTip } from './calendarDate';
import useSlate from './matchups/slate/useSlate';
import {
  GameBadges,
  SlateShell,
  TargetsPanel,
  TargetsToggle,
  entriesFor,
  fitCount,
  groupByTip,
} from './matchups/slate/parts';
import { useSlateMatchups } from './matchups/slate/slateMatchups';
import TeamBadge from './matchups/TeamBadge';
import {
  RankTrack,
  funnelRows,
  gamePath,
  nickname,
  postedLines,
  price,
  rowLabel,
  teamColor,
} from './matchups/slate/sheet';
import { storeMarket } from './matchups/marketMemory';
import { figuresFor, positionName } from './positionDefense/positionDefenseApi';
import { formatPct } from './positionDefense/PositionTiles';
import usePositionDefense from './positionDefense/usePositionDefense';

// Rows each side of league, before Show all.
const SHOWN = 4;

// A defense's biggest soft spot by position: the largest reading over players'
// own averages among the groups in these stats, at least +5%. Greyed (thin)
// and missing figures don't count; a tie keeps the first in stat, then group,
// order.
const SOFT_SPOT_STATS = ['PTS', 'REB', 'AST', '3PM'];
const SOFT_SPOT_FLOOR = 0.05;
const GROUPS_ONLY = ['group'];
const softSpot = (groups, tricode) =>
  SOFT_SPOT_STATS.flatMap((stat) => figuresFor(groups, tricode, stat, null) ?? [])
    .filter((cell) => !cell.thin && cell.vsExpected >= SOFT_SPOT_FLOOR)
    .reduce((best, cell) => (!best || cell.vsExpected > best.vsExpected ? cell : best), null);

// "6 out · 2 Q" from the slate's injury_counts; Doubtful counts with Q.
const injuryText = (counts) => {
  if (!counts) return null;
  const out = counts.Out ?? 0;
  const doubt = (counts.Questionable ?? 0) + (counts.Doubtful ?? 0);
  const parts = [out && `${out} out`, doubt && `${doubt} Q`].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
};

const Tick = ({ tricode }) => (
  <i className="ms-tick" style={{ '--team': teamColor(tricode) }} aria-hidden="true" />
);

function Rail({ games, data, selectedId, onSelect }) {
  const list = useRef(null);
  // Keep the chosen chip in view on the phone's scrolling row.
  useEffect(() => {
    list.current
      ?.querySelector('[aria-current="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [selectedId]);
  return (
    <nav className="ms-rail" aria-label="Games">
      <ul ref={list}>
        {groupByTip(games).flatMap((group) => [
          <li key={`tip-${group.tip}`} className="ms-rail-tip" aria-hidden="true">
            {group.tip}
          </li>,
          ...group.games.map((game) => {
            const selected = game.gameId === selectedId;
            const fits = fitCount(entriesFor(data, game)) > 0;
            return (
              <li key={game.gameId}>
                <button
                  type="button"
                  className="ms-card"
                  aria-current={selected ? 'true' : undefined}
                  data-targets={fits ? 'true' : undefined}
                  aria-label={`${game.away.tricode} @ ${game.home.tricode}, ${group.tip}`}
                  onClick={() => onSelect(game.gameId)}
                >
                  <span className="ms-card-teams">
                    <TeamBadge tricode={game.away.tricode} size="sm" />
                    <span className="ms-at">@</span>
                    <TeamBadge tricode={game.home.tricode} size="sm" />
                  </span>
                  <span className="ms-card-tip">{group.tip}</span>
                  <GameBadges game={game} />
                </button>
              </li>
            );
          }),
        ])}
      </ul>
    </nav>
  );
}

function SigmaToggle({ level, onChange }) {
  return (
    <div className="ms-seg" role="group" aria-label="Deviation">
      {[1, 2].map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={level === value}
          onClick={() => onChange(value)}
        >
          ≥{value}σ
        </button>
      ))}
    </div>
  );
}

function SoftSpot({ spot, tricode, to }) {
  const name = positionName(spot.position);
  return (
    <ol className="ms-rows ms-soft">
      <li>
        <Link
          className="ms-row"
          to={to}
          aria-label={`${tricode} allows ${name} ${spot.stat} ${formatPct(spot.vsExpected)} vs their own averages, rank ${spot.rank} of 30`}
          onClick={() => storeMarket(spot.stat)}
        >
          <span className="ms-row-name">
            {name}
            <span className="ms-dim"> {spot.stat}</span>
          </span>
          <b className="ms-pct">{formatPct(spot.vsExpected)}</b>
          <RankTrack rank={spot.rank} />
        </Link>
      </li>
    </ol>
  );
}

function FunnelRows({ rows, tricode, to }) {
  return (
    <ol className="ms-rows ms-funnels">
      {rows.map((row) => {
        const above = row.percent > 0;
        const size = Math.round(Math.abs(row.percent));
        return (
          <li key={row.key}>
            <Link
              className="ms-row"
              to={to}
              aria-label={`${tricode} allows ${rowLabel(row)} ${size}% ${above ? 'above' : 'below'} league, rank ${row.rank} of 30`}
            >
              <span className="ms-row-name">
                {row.name}
                {row.measure && <span className="ms-dim"> {row.measure}</span>}
              </span>
              <b className={`ms-pct${above ? '' : ' ms-less'}`}>
                {above ? '+' : '−'}
                {size}%
              </b>
              <RankTrack rank={row.rank} />
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

function DefenseColumn({ game, team, spot, level, linked, onLevel }) {
  const [all, setAll] = useState(false);
  const { more, less } = funnelRows(team, level);
  const count = more.length + less.length;
  const sides = [more, less].filter((rows) => rows.length > 0);
  const sheet = gamePath(game, linked, `?team=${team.teamId}&deviation=${level}`);
  return (
    <section className="ms-defense" aria-label={`What ${team.tricode} allows`}>
      <h4 className="ms-defense-head">
        <Tick tricode={team.tricode} />
        <span>What {team.tricode} allows</span>
        <span className="ms-count">
          {count} at ≥{level}σ
        </span>
      </h4>
      {spot && (
        <SoftSpot
          spot={spot}
          tricode={team.tricode}
          to={gamePath(game, linked, `?team=${team.teamId}`)}
        />
      )}
      {count === 0 ? (
        <p className="ms-none">
          Nothing {level}σ from league.
          {level === 2 && Object.values(funnelRows(team, 1)).flat().length > 0 && (
            <button type="button" className="ms-text-btn" onClick={() => onLevel(1)}>
              Show ≥1σ
            </button>
          )}
        </p>
      ) : (
        sides.map((rows) => (
          <FunnelRows
            key={rows === more ? 'more' : 'less'}
            rows={all ? rows : rows.slice(0, SHOWN)}
            tricode={team.tricode}
            to={sheet}
          />
        ))
      )}
      {sides.some((rows) => rows.length > SHOWN) && (
        <button
          type="button"
          className="ms-text-btn ms-more"
          aria-expanded={all}
          onClick={() => setAll((value) => !value)}
        >
          {all ? 'Show fewer' : `Show all ${count}`}
        </button>
      )}
    </section>
  );
}

function Lines({ game, matchup, linked }) {
  const rows = postedLines(matchup);
  if (rows.length === 0) return <p className="ms-none">No posted Points lines yet.</p>;
  return (
    <div className="ms-lines">
      {[game.away, game.home].map((side) => {
        const players = rows.filter((row) => row.tricode === side.tricode);
        if (players.length === 0) return null;
        return (
          <section key={side.teamId} className="ms-line-team" aria-label={`${side.tricode} lines`}>
            <h4 className="ms-line-head">
              <Tick tricode={side.tricode} />
              {side.tricode}
            </h4>
            <ul>
              {players.map((row) => (
                <li key={row.id}>
                  <Link
                    className="ms-line"
                    to={gamePath(game, linked, `?player=${row.id}`)}
                    title={row.source ? `${row.source} line and prices` : undefined}
                  >
                    <span className="ms-line-name">{row.name}</span>
                    <b className="ms-line-num">{row.line}</b>
                    <span className="ms-line-odds">
                      {row.source ? (
                        <>
                          <span>O {price(row.over)}</span>
                          <span>U {price(row.under)}</span>
                        </>
                      ) : (
                        <span className="ms-dim">no prices</span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function Preview({ game, matchup, groups, data, level, setLevel }) {
  const [open, setOpen] = useState(false);
  const all = entriesFor(data, game);
  const entries = fitCount(all) > 0 ? all : [];
  const tip = formatTip(game.scheduledAt);
  const injuries = injuryText(game.injuryCounts);
  const panelId = `ms-targets-${game.gameId}`;
  const teams =
    matchup && matchup !== 'error'
      ? [game.away, game.home].map((side) =>
          matchup.teams.find((team) => team.teamId === side.teamId),
        )
      : [];
  const spots = teams.map((team) => softSpot(groups, team.tricode));
  return (
    <section className="ms-pane" aria-labelledby="ms-title">
      <header className="ms-pane-head">
        <div>
          <h2 id="ms-title" className="ms-title">
            <span className="ms-title-side">
              <Tick tricode={game.away.tricode} />
              {nickname(game.away.name)}
            </span>
            <span className="ms-at">@</span>
            <span className="ms-title-side">
              <Tick tricode={game.home.tricode} />
              {nickname(game.home.name)}
            </span>
          </h2>
          <p className="ms-sub">
            {tip}
            {injuries && <span title="Injury report, both teams"> · {injuries}</span>}
          </p>
        </div>
        <Link className="ms-open" to={gamePath(game, data.linked)}>
          Open game
        </Link>
      </header>

      <div className="ms-block">
        <div className="ms-block-head">
          <h3>Biggest funnels</h3>
          <SigmaToggle level={level} onChange={setLevel} />
        </div>
        {matchup === undefined && <p className="ms-none">Reading the Defense Sheets…</p>}
        {matchup === 'error' && <p className="ms-none">Defense Sheets unavailable.</p>}
        {teams.length > 0 && (
          <div className="ms-defenses">
            {teams.map((team, index) => (
              <DefenseColumn
                key={`${team.teamId}-${level}`}
                game={game}
                team={team}
                spot={spots[index]}
                level={level}
                linked={data.linked}
                onLevel={setLevel}
              />
            ))}
          </div>
        )}
        <p className="ms-legend" aria-hidden="true">
          % vs league average, season
          {spots.some(Boolean) && '; positions vs players’ own averages'} · rank 1 allows the
          fewest, 30 the most
        </p>
      </div>

      {entries.length > 0 && (
        <div className="ms-block ms-targets">
          <TargetsToggle
            entries={entries}
            open={open}
            panelId={panelId}
            onToggle={() => setOpen((value) => !value)}
          />
          {open && (
            <TargetsPanel entries={entries} backtests={data.targetBacktests} panelId={panelId} />
          )}
        </div>
      )}

      <div className="ms-block">
        <div className="ms-block-head">
          <h3>Points lines</h3>
          <span className="ms-dim ms-note">one book's line and its own prices</span>
        </div>
        {matchup && matchup !== 'error' && (
          <Lines game={game} matchup={matchup} linked={data.linked} />
        )}
      </div>
    </section>
  );
}

function Board({ data, games }) {
  const ordered = groupByTip(games).flatMap((group) => group.games);
  const [chosen, setChosen] = useState(null);
  // ≥1σ first; ≥2σ narrows it.
  const [level, setLevel] = useState(1);
  const game = ordered.find((item) => item.gameId === chosen) ?? ordered[0];
  const matchupOf = useSlateMatchups(
    ordered.map((item) => item.gameId),
    game.gameId,
    data.season,
  );
  // Read here, above the keyed preview, so choosing another game reads nothing.
  const { group: groups } = usePositionDefense(data.season, GROUPS_ONLY);
  return (
    <div className="ms-split">
      <Rail games={games} data={data} selectedId={game.gameId} onSelect={setChosen} />
      <Preview
        key={game.gameId}
        game={game}
        matchup={matchupOf(game.gameId)}
        groups={groups}
        data={data}
        level={level}
        setLevel={setLevel}
      />
    </div>
  );
}

export default function SlatePage() {
  const data = useSlate();
  return <SlateShell data={data}>{(games) => <Board data={data} games={games} />}</SlateShell>;
}
