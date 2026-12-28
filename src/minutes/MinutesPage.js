import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import LoginButton from '../components/Auth/LoginButton';
import ErrorMessage from '../feedback/ErrorMessage';
import { getRequestErrorMessage, isRequestCancelled } from '../gameLogsApi';
import { formatCalendarDate, formatTip, isCalendarDate } from '../calendarDate';
import useDocumentTitle from '../useDocumentTitle';
import {
  fetchMinutesIndex,
  fetchMinutesPreview,
  fetchMinutesSlate,
  initialToggles,
  selectScenario,
  teamRows,
} from './minutesApi';
import '../SlatePage.css';
import './MinutesPage.css';

// A flag and a read's colour share one threshold: 4+ minutes off the last five.
const FLAG_GAP = 4;
// A row's bar is tonight's minutes out of a full game.
const FULL_GAME = 48;

const fmt = (value) => (value === null ? '–' : String(Math.round(value * 10) / 10));
const fmtActual = (value) => (value === 0 ? 'DNP' : fmt(value));
const whole = (value) => Math.round(Math.abs(value));
const arrow = (gap) => `${gap > 0 ? '↑' : '↓'}${whole(gap)}`;
const tone = (gap) => (gap > 0 ? 'is-up' : 'is-down');
const shortName = (name) => {
  const [first, ...rest] = name.split(' ');
  return rest.length ? `${first[0]}. ${rest.join(' ')}` : name;
};

const formatUpdated = (iso) =>
  new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));

const gapOf = (player) => (player.l5 === null ? 0 : player.min - player.l5);
const isFlag = (player) => Math.abs(gapOf(player)) >= FLAG_GAP;
// A role tag needs a real move: the read's role change plus 2+ minutes off his
// last five, or no last five at all.
const roleShift = (player) =>
  player.changed && (player.l5 === null || Math.abs(gapOf(player)) >= 2);

// `onSignUp` marks a questionable player whose cases need an account.
function Row({ row, showActual, onToggle, focusAt, onSignUp }) {
  const { player, sits, questionable, gain } = row;
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!focusAt) return;
    setOpen(true);
    ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  }, [focusAt]);
  const gap = gapOf(player);
  const flag = !sits && isFlag(player);
  const className = [
    'minutes-row',
    player.start ? '' : 'is-bench',
    sits ? 'is-sits' : '',
    focusAt ? 'is-focus' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <li ref={ref} className={className}>
      <div
        className={`minutes-line${sits ? '' : ' has-bar'}`}
        style={
          sits
            ? undefined
            : {
                '--minutes-w': `${(player.min / FULL_GAME) * 100}%`,
                '--minutes-l5': player.l5 === null ? 'none' : `${(player.l5 / FULL_GAME) * 100}%`,
              }
        }
      >
        <button
          type="button"
          className="minutes-name"
          aria-label={player.name}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className="minutes-full">{player.name}</span>
          <span className="minutes-short">{shortName(player.name)}</span>
        </button>
        {roleShift(player) && !sits && (
          <span className="minutes-role" title="Expected role change">
            role
          </span>
        )}
        {questionable && (
          <button
            type="button"
            className={`minutes-q${sits ? ' is-out' : ''}`}
            aria-label={`${player.name} sits`}
            aria-pressed={sits}
            onClick={() => onToggle(player.name, sits)}
          >
            {sits ? 'Sits' : 'Q'}
          </button>
        )}
        {onSignUp && (
          <button
            type="button"
            className="minutes-q"
            aria-label={`${player.name} sits, needs an account`}
            onClick={onSignUp}
          >
            Q
          </button>
        )}
        {gain > 0 && (
          <span className="minutes-gain" title="Minutes gained with a teammate sitting">
            ↑{whole(gain)}
          </span>
        )}
        {showActual && !sits && (
          <span className="minutes-actual">
            <span className="visually-hidden">played </span>
            {player.actual === null ? '–' : fmtActual(player.actual)}
          </span>
        )}
        {flag && gain === 0 && (
          <span className={`minutes-gap ${tone(gap)}`} title="Versus his last 5 games">
            {arrow(gap)}
          </span>
        )}
        <span className={`minutes-min${flag ? ` ${tone(gap)}` : ''}`}>
          {sits ? '–' : fmt(player.min)}
        </span>
      </div>
      {open && (
        <div className="minutes-detail">
          <p className="minutes-sentence">
            Projected <b>{fmt(player.min)}</b>
            {player.l5 !== null && (
              <>
                {' '}
                · averaged <b>{fmt(player.l5)}</b> his last 5 games
                {whole(gap) > 0 && (
                  <span className={flag ? tone(gap) : undefined}>
                    {' '}
                    ({whole(gap)} {gap > 0 ? 'more' : 'fewer'})
                  </span>
                )}
              </>
            )}
          </p>
          <p className="minutes-range">
            Likely range {fmt(player.lo)}–{fmt(player.hi)}
          </p>
          {player.why && <p className="minutes-why">{player.why}</p>}
        </div>
      )}
    </li>
  );
}

// How long an out player has been out: the full note, and a short one for phones.
const outNotes = ({ missed }) => {
  if (missed === 0) return ['new tonight', 'new'];
  if (missed === null) return ['out all season', 'season'];
  const games = `${missed} ${missed === 1 ? 'game' : 'games'}`;
  return [`out ${games}`, games];
};

// Players ruled out (crf04/statsplus#545): one row each, the reason a tap away.
function OutList({ out }) {
  const [openName, setOpenName] = useState(null);
  if (out.length === 0) return null;
  return (
    <div className="minutes-out">
      <span className="minutes-out-label">Out</span>
      <ul className="minutes-out-list">
        {out.map((player) => {
          const [note, shortNote] = outNotes(player);
          const open = openName === player.name;
          const detail = [
            player.reason,
            player.l5 === null ? '' : `usually ${Math.round(player.l5)} min`,
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <li key={player.name}>
              <button
                type="button"
                aria-label={`${player.name}, ${note}`}
                aria-expanded={open}
                onClick={() => setOpenName(open ? null : player.name)}
              >
                <span className={`minutes-out-name${player.missed === 0 ? ' is-new' : ''}`}>
                  <span className="minutes-full">{player.name}</span>
                  <span className="minutes-short">{shortName(player.name)}</span>
                </span>
                <span className="minutes-out-note">
                  <span className="minutes-full">{note}</span>
                  <span className="minutes-short">{shortNote}</span>
                </span>
              </button>
              {open && <p className="minutes-out-detail">{detail || 'No reason given'}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TeamColumn({ side, finished, benchOpen, onToggle, focus, locked = [], onSignUp }) {
  const { code, team, rows, index } = side;
  if (!team) {
    return (
      <section className="minutes-col" aria-label={`${code} minutes`}>
        <p className="minutes-empty">No read for {code}</p>
      </section>
    );
  }
  // Actual minutes belong to the case that happened.
  const happened = team.questionable.length === 0 || team.happened === index;
  const showActual = finished && happened && rows.some(({ player }) => player.actual !== null);
  const render = (row) => (
    <Row
      key={row.player.name}
      row={row}
      showActual={showActual}
      onToggle={onToggle}
      focusAt={focus?.name === row.player.name ? focus.at : 0}
      onSignUp={locked.includes(row.player.name) ? onSignUp : undefined}
    />
  );
  const starters = rows.filter(({ player }) => player.start);
  const bench = rows.filter(({ player }) => !player.start);
  return (
    <section
      className={`minutes-col${showActual ? ' has-actual' : ''}`}
      aria-label={`${code} minutes`}
    >
      <ul className="minutes-list">{starters.map(render)}</ul>
      {bench.length > 0 &&
        (benchOpen ? (
          <ul className="minutes-list minutes-bench">{bench.map(render)}</ul>
        ) : (
          <div className="minutes-bench-dots" aria-hidden="true">
            {bench.map(({ player, sits }) => (
              <i
                key={player.name}
                className={!sits && isFlag(player) ? tone(gapOf(player)) : undefined}
              />
            ))}
          </div>
        ))}
      <OutList out={team.out} />
    </section>
  );
}

// `locked` names each team's questionable players whose Q is a sign-up (the preview).
function GameCard({ game, slate, togglesFor, onToggle, focus, locked = {}, onSignUp }) {
  const [benchOpen, setBenchOpen] = useState(false);
  const sides = [game.away, game.home].map((code) => {
    const team = slate.teams[code];
    if (!team) return { code, team: null, rows: [], index: 0 };
    const toggles = togglesFor(code);
    return { code, team, rows: teamRows(team, toggles), index: selectScenario(team, toggles) };
  });
  const benchCounts = sides.map(({ rows }) => rows.filter(({ player }) => !player.start).length);
  // A Biggest changes pick on a bench player opens the bench to show him.
  const focusOnBench =
    focus &&
    sides.some(
      ({ code, rows }) =>
        code === focus.team &&
        rows.some(({ player }) => player.name === focus.name && !player.start),
    )
      ? focus.at
      : 0;
  useEffect(() => {
    if (focusOnBench) setBenchOpen(true);
  }, [focusOnBench]);
  return (
    <article className="minutes-card" aria-label={`${game.away} @ ${game.home}`}>
      <header className="minutes-card-head">
        <h3>
          <span>{game.away}</span>
          <span className="minutes-at">@</span>
          <span>{game.home}</span>
        </h3>
        <span className="minutes-time">
          {slate.finished ? 'Final' : game.tipAt ? formatTip(game.tipAt) : ''}
        </span>
      </header>
      <div className="minutes-cols">
        {sides.map((side) => (
          <TeamColumn
            key={side.code}
            side={side}
            finished={slate.finished}
            benchOpen={benchOpen}
            onToggle={onToggle(side.code)}
            focus={focus?.team === side.code ? focus : null}
            locked={locked[side.code]}
            onSignUp={onSignUp}
          />
        ))}
      </div>
      {benchCounts.some((n) => n > 0) && (
        <button
          type="button"
          className={`minutes-bench-toggle${benchOpen ? ' is-open' : ''}`}
          aria-expanded={benchOpen}
          onClick={() => setBenchOpen(!benchOpen)}
        >
          <span>{benchOpen ? 'Hide bench' : 'Show bench'}</span>
          {!benchOpen && <span className="minutes-bench-n"> {benchCounts.join(' · ')}</span>}
          <span className="minutes-chev" aria-hidden="true" />
        </button>
      )}
    </article>
  );
}

function BiggestChanges({ flags, onPick }) {
  if (flags.length === 0) return null;
  const ranked = [...flags].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  return (
    <section className="minutes-changes" aria-labelledby="minutes-changes">
      <h2 id="minutes-changes">
        Biggest changes <span>{flags.length}</span>
      </h2>
      <div className="minutes-strip">
        {ranked.map((flag) => (
          <button
            type="button"
            key={`${flag.team}-${flag.name}`}
            className="minutes-change"
            aria-label={`${flag.name}: ${Math.round(flag.min)} tonight vs ${Math.round(flag.l5)} usual`}
            onClick={() => onPick(flag.team, flag.name)}
          >
            <span className="minutes-change-top">
              <span className="minutes-change-name">{shortName(flag.name)}</span>
              <span className={`minutes-change-gap ${tone(flag.gap)}`}>{arrow(flag.gap)}</span>
            </span>
            <span className="minutes-change-nums">
              {flag.team} · {Math.round(flag.min)} tonight vs {Math.round(flag.l5)} usual
            </span>
            {flag.why && <span className="minutes-change-why">{flag.why}</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

const missTitle = (record) =>
  `Average miss over ${record.players.toLocaleString()} player-games: read ${record.read.toFixed(2)} min, last-five average ${record.l5 === null ? '–' : record.l5.toFixed(2)} min. Flags right ${record.flagHits} of ${record.flags}.`;

function MinutesKey() {
  return (
    <p className="minutes-key">
      <span>
        <b className="is-up">↑6</b> more minutes than usual
      </span>
      <span>
        <b className="is-down">↓5</b> fewer than usual
      </span>
      <span>
        <i className="minutes-key-bar" />
        tonight
        <i className="minutes-key-tick" />
        usual
      </span>
      <span>
        <b className="minutes-key-gold">↑3</b> gain if a teammate sits
      </span>
      <span>
        <b className="minutes-role">role</b> expected role change
      </span>
      <span className="minutes-key-note">
        Usual = his last 5 games. Coloured when 4+ min apart.
      </span>
    </p>
  );
}

function Board({ slate, record, showKey = true }) {
  // Toggles start where initialToggles puts them and live only for this date.
  const [picked, setPicked] = useState({});
  const [withNews, setWithNews] = useState(false);
  const [focus, setFocus] = useState(null);
  const togglesFor = (code) =>
    picked[code] ?? (slate.teams[code] ? initialToggles(slate.teams[code], slate.finished) : {});
  const toggle = (code) => (name, plays) =>
    setPicked((current) => ({ ...current, [code]: { ...togglesFor(code), [name]: plays } }));
  const hasNews = (code) => {
    const team = slate.teams[code];
    return Boolean(
      team &&
      (team.questionable.length > 0 ||
        team.out.some((player) => player.missed === 0) ||
        team.scenarios[0].players.some((player) => player.min > 0 && isFlag(player))),
    );
  };
  const games = withNews
    ? slate.games.filter((game) => hasNews(game.away) || hasNews(game.home))
    : slate.games;
  return (
    <div className="minutes-board">
      <div className="minutes-bar">
        <div className="minutes-seg" role="group" aria-label="Games">
          <button type="button" aria-pressed={!withNews} onClick={() => setWithNews(false)}>
            All <span>{slate.games.length}</span>
          </button>
          <button type="button" aria-pressed={withNews} onClick={() => setWithNews(true)}>
            With news
          </button>
        </div>
        {record?.read != null && (
          <span className="minutes-miss" title={missTitle(record)}>
            Typical miss ±{record.read.toFixed(1)} min
          </span>
        )}
      </div>
      {showKey && <MinutesKey />}
      <BiggestChanges
        flags={slate.flags}
        onPick={(code, name) => {
          // A change is read in the everyone-plays case; if the current toggles
          // leave him out, return his team there so the pick has a row to open.
          const team = slate.teams[code];
          const present =
            team && teamRows(team, togglesFor(code)).some((row) => row.player.name === name);
          if (team && !present) {
            setPicked((current) => ({
              ...current,
              [code]: Object.fromEntries(team.questionable.map((q) => [q, true])),
            }));
          }
          setFocus({ team: code, name, at: Date.now() });
        }}
      />
      <div className="minutes-grid">
        {games.map((game) => (
          <GameCard
            key={`${game.away}-${game.home}`}
            game={game}
            slate={slate}
            togglesFor={togglesFor}
            onToggle={toggle}
            focus={focus && [game.away, game.home].includes(focus.team) ? focus : null}
          />
        ))}
      </div>
    </div>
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
// Keyed by the link's game, '' for none.
const readPreview = (game, signal) => fetchMinutesPreview(game || null, { signal });
const noToggles = () => ({});
const noToggle = () => () => {};

function SignedInMinutes() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('date');
  const signedIn = !authLoading && isAuthenticated;

  const index = useRead(signedIn ? 'index' : null, readIndex);
  const newest = index.data?.dates[0]?.date ?? null;
  const date = requested ?? newest;
  const validDate = date !== null && isCalendarDate(date);
  const slate = useRead(signedIn && validDate ? date : null, readSlate);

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
          <Board key={doc.date} slate={doc} record={index.data?.record} />
        </>
      )}
    </main>
  );
}

const signUpTitle = (tonight) => {
  if (!tonight) return 'See every game';
  return tonight.games === 1
    ? "Open tonight's 1 game in full"
    : `See all ${tonight.games} games tonight`;
};

/*
 * Signed out (crf04/statsplus#639): tonight's one game from the preview, a
 * sign-up prompt, then the last finished date. After sign-in the full page
 * replaces this one, so a questionable player's Q has nothing to resume.
 */
function MinutesPreview() {
  const [searchParams] = useSearchParams();
  const preview = useRead(searchParams.get('game') ?? '', readPreview);
  const { signInWithGoogle } = useAuth();
  // A failed sign-in shows beside the prompt's button.
  const signUp = async () => {
    try {
      await signInWithGoogle();
    } catch {
      // AuthContext holds the message.
    }
  };
  const tonight = preview.data?.tonight ?? null;
  const lastFinished = preview.data?.lastFinished ?? null;
  return (
    <main className="slate-page minutes-page">
      <section className="slate-heading">
        <div className="slate-title">
          <p className="eyebrow">Projected minutes</p>
          <h1>{tonight ? formatCalendarDate(tonight.slate.date) : 'Minutes'}</h1>
        </div>
      </section>
      {preview.status === 'loading' && <p role="status">Loading minutes…</p>}
      {preview.status === 'error' && (
        <p role="alert">
          <ErrorMessage message={preview.error} />
        </p>
      )}
      {preview.status === 'ready' && !tonight && !lastFinished && (
        <div className="empty-slate">
          <h2>No minutes reads yet.</h2>
        </div>
      )}
      {tonight && (
        <div className="minutes-board minutes-tonight">
          <div className="minutes-grid">
            <GameCard
              game={tonight.slate.games[0]}
              slate={tonight.slate}
              togglesFor={noToggles}
              onToggle={noToggle}
              locked={tonight.questionable}
              onSignUp={signUp}
            />
          </div>
          <MinutesKey />
        </div>
      )}
      {(tonight || lastFinished) && (
        <section className="empty-slate minutes-signup" aria-labelledby="minutes-signup">
          <h2 id="minutes-signup">{signUpTitle(tonight)}</h2>
          <LoginButton size="sm" label="Sign up free" />
        </section>
      )}
      {lastFinished && (
        <section aria-labelledby="minutes-last">
          <h2 id="minutes-last" className="minutes-last">
            {formatCalendarDate(lastFinished.date)}
          </h2>
          <Board slate={lastFinished} showKey={!tonight} />
        </section>
      )}
    </main>
  );
}

export default function MinutesPage() {
  const { isAuthenticated, loading } = useAuth();
  useDocumentTitle('NBA Minutes Projections Today | CourtAI');
  return !loading && !isAuthenticated ? <MinutesPreview /> : <SignedInMinutes />;
}
