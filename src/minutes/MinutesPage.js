import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import LoginButton from '../components/Auth/LoginButton';
import ErrorMessage from '../feedback/ErrorMessage';
import { getRequestErrorMessage, isRequestCancelled } from '../gameLogsApi';
import { formatCalendarDate, formatTip, isCalendarDate } from '../calendarDate';
import useDocumentTitle from '../useDocumentTitle';
import { fetchMinutesIndex, fetchMinutesSlate, initialToggles, selectScenario } from './minutesApi';
import '../SlatePage.css';
import './MinutesPage.css';

// A flag and a read's colour share one threshold: 4+ minutes off the last five.
const FLAG_GAP = 4;

const fmt = (value) => (value === null ? '–' : String(Math.round(value * 10) / 10));
const fmtMiss = (value) => (value === null ? '–' : value.toFixed(2));
const fmtActual = (value) => (value === 0 ? 'DNP' : fmt(value));
const signed = (value) => `${value > 0 ? '+' : ''}${fmt(value)}`;

const formatUpdated = (iso) =>
  new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));

const direction = (read, l5) => {
  if (l5 === null) return '';
  if (read - l5 >= FLAG_GAP) return ' is-up';
  if (l5 - read >= FLAG_GAP) return ' is-down';
  return '';
};

/*
 * The running record against the honest baseline: how far the read missed a
 * player's minutes, beside how far his last-five average missed them.
 */
function TrackRecord({ record, score }) {
  const beat = record.read !== null && record.l5 !== null && record.read < record.l5;
  return (
    <section className="minutes-record" aria-label="Track record">
      <div className="minutes-record-head">
        <h2>Track record</h2>
        <p>
          {record.players.toLocaleString()} player-games · average miss in minutes, players at 10+
          who played
        </p>
      </div>
      <dl className="minutes-record-stats">
        <div className={beat ? 'is-lead' : undefined}>
          <dt>Read</dt>
          <dd>{fmtMiss(record.read)}</dd>
        </div>
        <div>
          <dt>Last five</dt>
          <dd>{fmtMiss(record.l5)}</dd>
        </div>
        <div>
          <dt>Flags right</dt>
          <dd>
            {record.flagHits} <span>of {record.flags}</span>
          </dd>
        </div>
      </dl>
      {score && (
        <p className="minutes-record-date">
          This date: read missed by {fmtMiss(score.read)}, last five by {fmtMiss(score.l5)} · flags
          right {score.flagHits} of {score.flags}
        </p>
      )}
    </section>
  );
}

const FLAGS_SHOWN = 8;

function Flags({ flags }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? flags : flags.slice(0, FLAGS_SHOWN);
  return (
    <section className="minutes-section" aria-labelledby="minutes-flags">
      <h2 id="minutes-flags">
        Flags <span>read 4+ minutes off the last five</span>
      </h2>
      {flags.length === 0 ? (
        <p className="minutes-empty">No flags on this date.</p>
      ) : (
        <ul className="minutes-flags">
          {shown.map((flag) => (
            <li key={`${flag.team}-${flag.name}`} aria-label={`${flag.name} flag`}>
              <div className="minutes-flag-top">
                <span>
                  <b>{flag.name}</b> <span className="minutes-team">{flag.team}</span>
                </span>
                <span className={`minutes-gap${flag.gap > 0 ? ' is-up' : ' is-down'}`}>
                  {signed(flag.gap)}
                </span>
              </div>
              <p className="minutes-flag-figures">
                read {fmt(flag.min)} · last 5 {fmt(flag.l5)}
                {flag.actual !== null && ` · played ${fmtActual(flag.actual)}`}
              </p>
              {flag.why && <p className="minutes-why">{flag.why}</p>}
            </li>
          ))}
        </ul>
      )}
      {flags.length > FLAGS_SHOWN && (
        <button type="button" className="minutes-more" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer flags' : `Show all ${flags.length} flags`}
        </button>
      )}
    </section>
  );
}

function Swings({ swings }) {
  if (swings.length === 0) return null;
  return (
    <section className="minutes-section" aria-labelledby="minutes-swings">
      <h2 id="minutes-swings">
        If they sit <span>teammates who gain 4+ minutes</span>
      </h2>
      <ul className="minutes-swings">
        {swings.map((swing) => (
          <li key={`${swing.team}-${swing.out}`}>
            <p className="minutes-swing-head">
              <b>{swing.out}</b> sits <span className="minutes-team">{swing.team}</span>
            </p>
            {swing.gainers.map((gainer) => (
              <p className="minutes-swing-gainer" key={gainer.name}>
                <span>{gainer.name}</span>
                <span className="minutes-num">
                  <span className="minutes-dim">{fmt(gainer.from)} →</span> <b>{fmt(gainer.to)}</b>
                </span>
              </p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlayerRow({ player, showActual }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr className={player.start ? undefined : 'is-bench'}>
        <th scope="row">
          <button
            type="button"
            className="minutes-player"
            aria-expanded={open}
            disabled={!player.why}
            onClick={() => setOpen((value) => !value)}
          >
            {player.name}
            {player.start && <abbr title="Starter">S</abbr>}
            {player.changed && <span className="minutes-role">Role</span>}
          </button>
        </th>
        <td className={`minutes-read${direction(player.min, player.l5)}`}>{fmt(player.min)}</td>
        <td className="minutes-dim">
          {fmt(player.lo)}–{fmt(player.hi)}
        </td>
        <td className="minutes-dim">{fmt(player.l5)}</td>
        {showActual && <td>{player.actual === null ? '–' : fmtActual(player.actual)}</td>}
      </tr>
      {open && (
        <tr className="minutes-reason">
          <td colSpan={showActual ? 5 : 4}>{player.why}</td>
        </tr>
      )}
    </>
  );
}

function TeamPanel({ code, team, toggles, onToggle, finished }) {
  if (!team) {
    return (
      <section className="minutes-team-panel" aria-label={`${code} minutes`}>
        <h4>{code}</h4>
        <p className="minutes-empty">No read for this team.</p>
      </section>
    );
  }
  const index = selectScenario(team, toggles);
  const { players } = team.scenarios[index];
  const shown = players.filter((player) => player.min > 0 || (player.actual ?? 0) > 0);
  // Actual minutes belong to the case that happened.
  const happened = team.questionable.length === 0 || team.happened === index;
  const showActual = finished && happened && players.some((player) => player.actual !== null);
  return (
    <section className="minutes-team-panel" aria-label={`${code} minutes`}>
      <div className="minutes-team-head">
        <h4>{code}</h4>
        {finished && team.happened === index && team.questionable.length > 0 && (
          <span className="minutes-happened">What happened</span>
        )}
      </div>
      {team.questionable.length > 0 && (
        <div className="minutes-cases">
          {team.questionable.map((name) => {
            const plays = toggles[name] ?? true;
            return (
              <div className="minutes-case" role="group" aria-label={name} key={name}>
                <span>{name}</span>
                <span className="minutes-case-switch">
                  <button type="button" aria-pressed={plays} onClick={() => onToggle(name, true)}>
                    Plays
                  </button>
                  <button type="button" aria-pressed={!plays} onClick={() => onToggle(name, false)}>
                    Sits
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      )}
      <table className="minutes-table">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Read</th>
            <th scope="col">Range</th>
            <th scope="col">
              <abbr title="Last five games">L5</abbr>
            </th>
            {showActual && <th scope="col">Actual</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((player) => (
            <PlayerRow key={player.name} player={player} showActual={showActual} />
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Games({ slate }) {
  // Toggles start where initialToggles puts them and live only for this date.
  const [picked, setPicked] = useState({});
  const togglesFor = (code) =>
    picked[code] ?? (slate.teams[code] ? initialToggles(slate.teams[code], slate.finished) : {});
  const toggle = (code) => (name, plays) =>
    setPicked((current) => ({ ...current, [code]: { ...togglesFor(code), [name]: plays } }));

  return (
    <section className="minutes-section" aria-labelledby="minutes-games">
      <h2 id="minutes-games">
        Every team <span>tap a player for the reason</span>
      </h2>
      <div className="minutes-games">
        {slate.games.map((game) => (
          <article className="minutes-game" key={`${game.away}-${game.home}`}>
            <h3>
              {game.away} @ {game.home}
              {game.tipAt && <span>{formatTip(game.tipAt)}</span>}
            </h3>
            <div className="minutes-sides">
              {[game.away, game.home].map((code) => (
                <TeamPanel
                  key={code}
                  code={code}
                  team={slate.teams[code]}
                  toggles={togglesFor(code)}
                  onToggle={toggle(code)}
                  finished={slate.finished}
                />
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/*
 * One read keyed by what it asks for: a null key asks nothing, and a new key
 * abandons the read in flight. A result shows only while its key is the one
 * asked for. Each fetcher is module-level, so the key alone decides when to
 * read again.
 */
const useRead = (key, fetcher) => {
  const [state, setState] = useState({ key: null, status: 'idle', data: null, error: null });
  useEffect(() => {
    if (key === null) return undefined;
    const controller = new AbortController();
    setState({ key, status: 'loading', data: null, error: null });
    fetcher(key, controller.signal)
      .then((data) => setState({ key, status: 'ready', data, error: null }))
      .catch((error) => {
        if (!isRequestCancelled(error)) {
          setState({
            key,
            status: 'error',
            data: null,
            error: getRequestErrorMessage(error, 'Unable to load minutes. Please try again.'),
          });
        }
      });
    return () => controller.abort();
  }, [key, fetcher]);
  if (state.key === key) return state;
  return { key, status: key === null ? 'idle' : 'loading', data: null, error: null };
};

const readIndex = (_, signal) => fetchMinutesIndex({ signal });
const readSlate = (date, signal) => fetchMinutesSlate(date, { signal });

export default function MinutesPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('date');
  const signedIn = !authLoading && isAuthenticated;
  useDocumentTitle('Minutes · CourtAI');

  const index = useRead(signedIn ? 'index' : null, readIndex);
  const newest = index.data?.dates[0]?.date ?? null;
  const date = requested ?? newest;
  const validDate = date !== null && isCalendarDate(date);
  const slate = useRead(signedIn && validDate ? date : null, readSlate);

  if (!authLoading && !isAuthenticated) {
    return (
      <main className="slate-page signed-out-slate">
        <h1>Sign in to view minutes</h1>
        <p>
          A free account unlocks tonight&apos;s projected minutes. Sign up with Google to open them.
        </p>
        <LoginButton size="sm" label="Sign up free" />
      </main>
    );
  }

  const dates = index.data?.dates.map((entry) => entry.date) ?? [];
  const older = validDate ? dates.find((entry) => entry < date) : undefined;
  const newer = validDate ? dates.filter((entry) => entry > date).at(-1) : undefined;
  const choose = (next) => setSearchParams({ date: next });
  const doc = slate.data;

  return (
    <main className="slate-page minutes-page">
      <section className="slate-heading">
        <div className="slate-title">
          <p className="eyebrow">Projected minutes</p>
          <h1>{validDate ? formatCalendarDate(date) : 'Minutes'}</h1>
        </div>
        {dates.length > 0 && (
          <div className="date-controls">
            <button
              type="button"
              aria-label="Previous date"
              disabled={!older}
              onClick={() => choose(older)}
            >
              ←
            </button>
            <label className="date-field">
              <span className="visually-hidden">Minutes date</span>
              <select
                value={dates.includes(date) ? date : ''}
                onChange={(e) => choose(e.target.value)}
              >
                {!dates.includes(date) && <option value="">{date}</option>}
                {index.data.dates.map((entry) => (
                  <option key={entry.date} value={entry.date}>
                    {entry.date}
                    {entry.score ? '' : ' · pending'}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-label="Next date"
              disabled={!newer}
              onClick={() => choose(newer)}
            >
              →
            </button>
          </div>
        )}
      </section>

      {index.status === 'error' && (
        <p role="alert">
          <ErrorMessage message={index.error} />
        </p>
      )}
      {index.status === 'ready' && dates.length === 0 && !requested && (
        <div className="empty-slate">
          <h2>No minutes reads yet.</h2>
          <p>Reads appear here once the first slate is published.</p>
        </div>
      )}
      {requested !== null && !validDate && <p>Requested date “{requested}” is invalid.</p>}

      {(index.status === 'loading' || slate.status === 'loading') && (
        <p role="status">Loading minutes…</p>
      )}
      {slate.status === 'error' && (
        <p role="alert">
          <ErrorMessage message={slate.error} />
        </p>
      )}
      {slate.status === 'ready' && doc === null && (
        <div className="empty-slate">
          <h2>No minutes read for this date.</h2>
          <p>
            Only dates with a published read have minutes.{' '}
            {newest && <Link to={`/minutes?date=${newest}`}>Open the newest read →</Link>}
          </p>
        </div>
      )}
      {doc && (
        <>
          <p className="slate-status minutes-status">
            <span>
              {doc.games.length} {doc.games.length === 1 ? 'game' : 'games'}
            </span>
            <span className={doc.finished ? 'minutes-final' : 'minutes-open'}>
              {doc.finished ? 'Final · actual minutes in' : 'Before tip'}
            </span>
            <span className="minutes-dim">Updated {formatUpdated(doc.updatedAt)}</span>
          </p>
          {index.data && <TrackRecord record={index.data.record} score={doc.score} />}
          <Flags flags={doc.flags} />
          <Swings swings={doc.swings} />
          <Games key={doc.date} slate={doc} />
        </>
      )}
    </main>
  );
}
