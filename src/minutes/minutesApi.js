import { apiClient, getApiUrl } from '../config';
import { isCalendarDate } from '../calendarDate';
import { isRecord } from '../decoding';
import { NBA_TEAM_TRICODES } from '../targets/targetCatalog';
import { parseIsoTimestamp } from './isoTimestamp';

/*
 * Minutes Slates (crf04/statsplus#534, docs/contracts/minutes-slates.md in the
 * coordination repository): one projected-minutes document per Slate Date,
 * built by the owner's prop-research passes and stored as pushed. The page
 * reads the index of every stored date and one date's document.
 *
 * A refusal names the first field it could not use, as the backend's push
 * validation does, so a bad document points at itself.
 */
const invalid = (path) =>
  new Error(`The minutes endpoint returned an invalid response at ${path}.`);

const TRICODES = new Set(NBA_TEAM_TRICODES);
// Bounds the contract sets on every number and count its table leaves open.
const MAGNITUDE = [-1000, 1000];
const MAX_COUNT = 1_000_000;

const string = (value, path, max) => {
  if (typeof value !== 'string' || !value || value.length > max) throw invalid(path);
  return value;
};
// A reason may be empty: the pipeline strips clauses that mention a line.
const reason = (value, path) => {
  if (typeof value !== 'string' || value.length > 600) throw invalid(path);
  return value;
};
const boolean = (value, path) => {
  if (typeof value !== 'boolean') throw invalid(path);
  return value;
};
const number = (value, path, [min, max] = MAGNITUDE) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw invalid(path);
  }
  return value;
};
const numberOrNull = (value, path, range) => (value === null ? null : number(value, path, range));
const count = (value, path, max = MAX_COUNT) => {
  if (!Number.isInteger(value) || value < 0 || value > max) throw invalid(path);
  return value;
};
const tricode = (value, path) => {
  if (!TRICODES.has(value)) throw invalid(path);
  return value;
};
// The instant in UTC, so any offset form the backend accepts reads the same.
const instant = (value, path) => {
  const ms = parseIsoTimestamp(value);
  if (ms === null) throw invalid(path);
  return new Date(ms).toISOString();
};
const list = (value, path, max, decode) => {
  if (!Array.isArray(value) || value.length > max) throw invalid(path);
  return value.map((item, index) => decode(item, `${path}[${index}]`));
};
const record = (value, path) => {
  if (!isRecord(value)) throw invalid(path);
  return value;
};

const MINUTES = [0, 60];
const ACTUAL_MINUTES = [0, 70];

// Null until the date's games finish; `read` and `l5` are mean absolute misses
// in minutes, null when no player qualified.
// One date's counts are bounded; the index record sums them over every date.
const decodeScore = (value, path, maxCount = MAX_COUNT) => {
  record(value, path);
  const flags = count(value.flags, `${path}.flags`, maxCount);
  const flagHits = count(value.flag_hits, `${path}.flag_hits`, maxCount);
  if (flagHits > flags) throw invalid(`${path}.flag_hits`);
  return {
    players: count(value.players, `${path}.players`, maxCount),
    read: numberOrNull(value.read, `${path}.read`),
    l5: numberOrNull(value.l5, `${path}.l5`),
    flags,
    flagHits,
  };
};
const decodeScoreOrNull = (value, path) => (value === null ? null : decodeScore(value, path));

const decodeIndexDate = (value, path) => {
  record(value, path);
  if (!isCalendarDate(value.date)) throw invalid(`${path}.date`);
  return {
    date: value.date,
    games: count(value.games, `${path}.games`),
    flags: count(value.flags, `${path}.flags`),
    score: decodeScoreOrNull(value.score, `${path}.score`),
  };
};

export const decodeMinutesIndex = (payload) => {
  record(payload, '$');
  return {
    dates: list(payload.dates, 'dates', Infinity, decodeIndexDate),
    record: decodeScore(payload.record, 'record', Number.MAX_SAFE_INTEGER),
  };
};

// `actual` is absent before the game finishes and null for a case that did not happen.
const decodePlayer = (value, path) => {
  record(value, path);
  const min = number(value.min, `${path}.min`, MINUTES);
  const lo = number(value.lo, `${path}.lo`, MINUTES);
  const hi = number(value.hi, `${path}.hi`, MINUTES);
  if (lo > min) throw invalid(`${path}.lo`);
  if (hi < min) throw invalid(`${path}.hi`);
  return {
    name: string(value.name, `${path}.name`, 80),
    start: boolean(value.start, `${path}.start`),
    min,
    lo,
    hi,
    changed: boolean(value.changed, `${path}.changed`),
    l5: numberOrNull(value.l5, `${path}.l5`, MINUTES),
    why: reason(value.why, `${path}.why`),
    actual:
      value.actual === undefined
        ? null
        : numberOrNull(value.actual, `${path}.actual`, ACTUAL_MINUTES),
  };
};

/*
 * A team's cases: one scenario per plays/sits combination of its questionable
 * players, scenario 0 with every one playing. Every combination appears exactly
 * once, so a set of toggles always selects one scenario.
 */
/*
 * Players ruled out (crf04/statsplus#545). Optional: documents built before it
 * have none. `missed` counts team games missed in a row before the date (0 =
 * this date is the first, null = no games this season); `l5` is only set
 * while the absence is recent (missed 6 or fewer). No G League assignment, and
 * nobody questionable or read above 0 minutes in any scenario (`read`).
 */
const MAX_OUT = 25;
const MAX_MISSED_WITH_L5 = 6;
const decodeOut = (value, path, read) => {
  if (value === undefined) return [];
  const out = list(value, path, MAX_OUT, (entry, at) => {
    record(entry, at);
    const missed = entry.missed === null ? null : count(entry.missed, `${at}.missed`);
    const l5 = numberOrNull(entry.l5, `${at}.l5`, MINUTES);
    if (l5 !== null && (missed === null || missed > MAX_MISSED_WITH_L5)) throw invalid(`${at}.l5`);
    if (
      typeof entry.reason !== 'string' ||
      entry.reason.length > 120 ||
      entry.reason.startsWith('G League')
    ) {
      throw invalid(`${at}.reason`);
    }
    const name = string(entry.name, `${at}.name`, 80);
    if (read.has(name)) throw invalid(`${at}.name`);
    return { name, reason: entry.reason, missed, l5 };
  });
  out.forEach(({ name }, index) => {
    if (out.findIndex((other) => other.name === name) !== index) {
      throw invalid(`${path}[${index}].name`);
    }
  });
  return out;
};

const decodeTeam = (finished) => (value, path) => {
  record(value, path);
  const questionable = list(value.questionable, `${path}.questionable`, 5, (name, at) =>
    string(name, at, 80),
  );
  questionable.forEach((name, index) => {
    if (questionable.indexOf(name) !== index) throw invalid(`${path}.questionable[${index}]`);
  });
  const scenarios = list(value.scenarios, `${path}.scenarios`, Infinity, (scenario, at) => {
    record(scenario, at);
    record(scenario.if, `${at}.if`);
    const names = Object.keys(scenario.if);
    if (names.length !== questionable.length || names.some((n) => !questionable.includes(n))) {
      throw invalid(`${at}.if`);
    }
    const plays = Object.fromEntries(
      questionable.map((name) => [name, boolean(scenario.if[name], `${at}.if.${name}`)]),
    );
    return { plays, players: list(scenario.players, `${at}.players`, 25, decodePlayer) };
  });
  if (scenarios.length !== 2 ** questionable.length) throw invalid(`${path}.scenarios`);
  const combinations = new Set(
    scenarios.map(({ plays }) => questionable.map((n) => plays[n]).join()),
  );
  if (combinations.size !== scenarios.length) throw invalid(`${path}.scenarios`);
  if (!scenarios[0] || questionable.some((name) => !scenarios[0].plays[name])) {
    throw invalid(`${path}.scenarios[0].if`);
  }
  // Who played is known only once the date finishes, and only splits a team with cases.
  const happened = value.happened;
  if (
    happened !== null &&
    (!finished ||
      questionable.length === 0 ||
      !Number.isInteger(happened) ||
      happened < 0 ||
      happened >= scenarios.length)
  ) {
    throw invalid(`${path}.happened`);
  }
  const read = new Set([
    ...questionable,
    ...scenarios.flatMap(({ players }) => players.filter((p) => p.min > 0).map((p) => p.name)),
  ]);
  return { questionable, scenarios, happened, out: decodeOut(value.out, `${path}.out`, read) };
};

const decodeGame = (value, path) => {
  record(value, path);
  return {
    away: tricode(value.away, `${path}.away`),
    home: tricode(value.home, `${path}.home`),
    tipAt: value.tip_at === null ? null : instant(value.tip_at, `${path}.tip_at`),
  };
};

const decodeFlag = (value, path) => {
  record(value, path);
  return {
    team: tricode(value.team, `${path}.team`),
    name: string(value.name, `${path}.name`, 80),
    min: number(value.min, `${path}.min`),
    l5: number(value.l5, `${path}.l5`),
    gap: number(value.gap, `${path}.gap`),
    why: reason(value.why, `${path}.why`),
    changed: boolean(value.changed, `${path}.changed`),
    actual: value.actual === undefined ? null : numberOrNull(value.actual, `${path}.actual`),
  };
};

const decodeSwing = (teams) => (value, path) => {
  record(value, path);
  const team = tricode(value.team, `${path}.team`);
  const out = string(value.out, `${path}.out`, 80);
  if (!teams[team]?.questionable.includes(out)) throw invalid(`${path}.out`);
  return {
    team,
    out,
    gainers: list(value.gainers, `${path}.gainers`, Infinity, (gainer, at) => {
      record(gainer, at);
      return {
        name: string(gainer.name, `${at}.name`, 80),
        from: number(gainer.from, `${at}.from`),
        to: number(gainer.to, `${at}.to`),
      };
    }),
  };
};

// `at` names where the document sits in a larger response, for refusals.
export const decodeMinutesSlate = (payload, at = '') => {
  const path = (field) => (at ? `${at}.${field}` : field);
  record(payload, at || '$');
  if (!isCalendarDate(payload.date)) throw invalid(path('date'));
  const finished = boolean(payload.finished, path('finished'));
  record(payload.teams, path('teams'));
  const codes = Object.keys(payload.teams);
  if (codes.length > 30) throw invalid(path('teams'));
  const teams = Object.fromEntries(
    codes.map((code) => [
      tricode(code, path(`teams.${code}`)),
      decodeTeam(finished)(payload.teams[code], path(`teams.${code}`)),
    ]),
  );
  // The score is the finished date's; before then there is nothing to grade.
  if (!finished && payload.score !== null) throw invalid(path('score'));
  return {
    date: payload.date,
    updatedAt: instant(payload.updated_at, path('updated_at')),
    finished,
    games: list(payload.games, path('games'), 20, decodeGame),
    teams,
    flags: list(payload.flags, path('flags'), 120, decodeFlag),
    swings: list(payload.swings, path('swings'), 60, decodeSwing(teams)),
    score: decodeScoreOrNull(payload.score, path('score')),
  };
};

/*
 * The signed-out preview (section D, crf04/statsplus#639): tonight cut to one
 * game, each team on its everyone-plays case alone (so no swings), with the names whose
 * status splits it and the night's game count; and the last finished date as
 * pushed. Either is null when nothing qualifies.
 */
const decodeTonight = (value) => {
  record(value, 'tonight');
  const slate = decodeMinutesSlate(value.slate, 'tonight.slate');
  if (slate.finished) throw invalid('tonight.slate.finished');
  if (slate.games.length !== 1) throw invalid('tonight.slate.games');
  const [{ away, home }] = slate.games;
  const codes = Object.keys(slate.teams);
  codes.forEach((code) => {
    if (code !== away && code !== home) throw invalid(`tonight.slate.teams.${code}`);
    if (slate.teams[code].questionable.length) {
      throw invalid(`tonight.slate.teams.${code}.questionable`);
    }
  });
  slate.flags.forEach((flag, index) => {
    if (!codes.includes(flag.team)) throw invalid(`tonight.slate.flags[${index}].team`);
  });
  record(value.questionable, 'tonight.questionable');
  const named = Object.keys(value.questionable);
  if (named.length !== codes.length || named.some((code) => !codes.includes(code))) {
    throw invalid('tonight.questionable');
  }
  const questionable = Object.fromEntries(
    codes.map((code) => [
      code,
      list(value.questionable[code], `tonight.questionable.${code}`, 5, (name, at) =>
        string(name, at, 80),
      ),
    ]),
  );
  const games = count(value.games, 'tonight.games', 20);
  if (games < 1) throw invalid('tonight.games');
  return { slate, questionable, games };
};

export const decodeMinutesPreview = (payload) => {
  record(payload, '$');
  if (payload.tonight === undefined) throw invalid('tonight');
  if (payload.last_finished === undefined) throw invalid('last_finished');
  const lastFinished =
    payload.last_finished === null
      ? null
      : decodeMinutesSlate(payload.last_finished, 'last_finished');
  if (lastFinished && !lastFinished.finished) throw invalid('last_finished.finished');
  return {
    tonight: payload.tonight === null ? null : decodeTonight(payload.tonight),
    lastFinished,
  };
};

/*
 * The toggles a team opens with: every questionable player plays (scenario 0),
 * except on a finished date, where the case that happened is the one with
 * actual minutes to show.
 */
export const initialToggles = (team, finished) =>
  finished && team.happened !== null
    ? { ...team.scenarios[team.happened].plays }
    : Object.fromEntries(team.questionable.map((name) => [name, true]));

// The scenario index matching the toggles; a name the toggles leave out plays.
export const selectScenario = (team, toggles) =>
  team.scenarios.findIndex(({ plays }) =>
    team.questionable.every((name) => plays[name] === (toggles[name] ?? true)),
  );

/*
 * A team's lineup for the toggles, in scenario 0's order: a sitting player
 * keeps his place, and players who appear only once someone sits come last.
 * `gain` is the minutes a player takes over scenario 0 while a teammate sits,
 * kept only at a minute or more.
 */
export const teamRows = (team, toggles) => {
  const { players } = team.scenarios[selectScenario(team, toggles)];
  const base = team.scenarios[0].players;
  const baseMinutes = new Map(base.map((player) => [player.name, player.min]));
  const current = new Map(players.map((player) => [player.name, player]));
  const anySits = team.questionable.some((name) => toggles[name] === false);
  const plays = (player) => player.min > 0 || (player.actual ?? 0) > 0;
  const row = (player, sits, gained) => {
    const gain = anySits && !sits ? Math.round(gained * 10) / 10 : 0;
    return {
      player,
      sits,
      questionable: team.questionable.includes(player.name),
      gain: gain >= 1 ? gain : 0,
    };
  };
  return [
    // A questionable player keeps his row in every case, so he can be toggled back.
    ...base.flatMap((first) => {
      const sits = toggles[first.name] === false;
      if (team.questionable.includes(first.name)) {
        const player = sits ? first : (current.get(first.name) ?? first);
        return [row(player, sits, player.min - first.min)];
      }
      const player = current.get(first.name);
      return player && plays(player) ? [row(player, false, player.min - first.min)] : [];
    }),
    ...players
      .filter((player) => !baseMinutes.has(player.name) && plays(player))
      .map((player) => row(player, false, player.min)),
  ];
};

export const fetchMinutesIndex = async ({ signal } = {}) => {
  const response = await apiClient.get(getApiUrl('MINUTES_SLATES'), { signal });
  return decodeMinutesIndex(response.data);
};

// One date's document, or null when the date has none (404).
export const fetchMinutesSlate = async (date, { signal } = {}) => {
  try {
    const response = await apiClient.get(`${getApiUrl('MINUTES_SLATES')}/${date}`, { signal });
    const slate = decodeMinutesSlate(response.data);
    if (slate.date !== date) throw invalid('date');
    return slate;
  } catch (error) {
    if (error?.response?.status === 404) return null;
    throw error;
  }
};

// The signed-out preview, for the game a link names (`AWAY-HOME`) or none.
export const fetchMinutesPreview = async (game, { signal } = {}) => {
  const response = await apiClient.get(getApiUrl('MINUTES_PREVIEW'), {
    signal,
    params: game ? { game } : {},
  });
  return decodeMinutesPreview(response.data);
};
