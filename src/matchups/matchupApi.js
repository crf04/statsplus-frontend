import { apiClient, getApiUrl } from '../config';
import {
  derivePoolStatusFromProviders,
  deriveScheduleStatus,
  isStatusAllowed,
  statusAllowsNullRetrievedAt,
} from '../slateStatus';
import { seasonRefusalOr, servingSeasonDecoders } from '../servingSeason';

const invalid = () => new Error('The matchup endpoint returned an invalid response.');
const selectionInvalid = () =>
  new Error('The matchup selection endpoint returned an invalid response.');
const requireSelectionString = (value) => {
  if (typeof value !== 'string' || !value) throw selectionInvalid();
  return value;
};
const requireSelectionNumber = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw selectionInvalid();
  return value;
};
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const requireString = (value) => {
  if (typeof value !== 'string' || !value) throw invalid();
  return value;
};
const requireNumber = (value) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw invalid();
  return value;
};
const { decodeSeason, decodeWindowGames, decodeTrailing, decodeSeasonContext } =
  servingSeasonDecoders(invalid);
const { decodeSeasonContext: selectionSeasonContext } = servingSeasonDecoders(selectionInvalid);
const decodeRelativePercentage = (value) => (value === null ? null : requireNumber(value));
const requireNumberOrNull = (value) => (value === null ? null : requireNumber(value));
const requireInteger = (value) => {
  if (!Number.isInteger(value)) throw invalid();
  return value;
};
const requireStringList = (value) => {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) throw invalid();
  return value;
};
const camelKey = (key) => key.replace(/_([a-z0-9])/g, (_match, letter) => letter.toUpperCase());
// Shooting lines the Matchup posted before it scored them (statsplus#370). A
// backend that predates statsplus#407 sends each empty score windows, which the
// decoder drops so the market reads as unscored.
const SHOOTING_MARKETS = ['FTA', 'FTM', 'FGM', 'FG2M'];
const MARKET_CATEGORIES = new Set([
  'PTS',
  'REB',
  'AST',
  '3PM',
  'FGA',
  'FG2A',
  'FG3A',
  'PRA',
  'PA',
  'PR',
  'RA',
  'TOV',
  'STL',
  'BLK',
  'STKS',
  ...SHOOTING_MARKETS,
]);

const DEFENSE_BASES = [
  'play_types',
  'shot_zones',
  'shot_types',
  'assist_locations',
  'traditional',
  'rebound_types',
];
// The backend adds Rebound Types after this decoder ships (crf04/statsplus#234),
// so a response may omit it everywhere it would appear and still decode.
const OPTIONAL_BASES = new Set(['rebound_types']);
const DIET_BASES = DEFENSE_BASES.filter((base) => base !== 'traditional');

// A response names every required base and, of the optional ones, only those it
// has published. Returns the bases present, in contract order.
const presentBases = (value, bases) => {
  const keys = Object.keys(value);
  if (
    keys.length !== new Set(keys).size ||
    keys.some((key) => !bases.includes(key)) ||
    bases.some((base) => !OPTIONAL_BASES.has(base) && !Object.hasOwn(value, base))
  ) {
    throw invalid();
  }
  return bases.filter((base) => Object.hasOwn(value, base));
};

/*
 * The wire names a base in snake case and this decoder hands it over in camel
 * case. A surface that has to write a base back to the wire — the base of a
 * Qualifier, say — reads the pairing from here rather than spelling the four
 * names a second time. `traditional` is absent because it is a team-only base
 * with no player diet behind it, which is exactly what makes a Defense Sheet
 * row on that base uncapturable. `rebound_types` is absent because a Target
 * cannot qualify on it yet.
 */
export const DIET_BASE_WIRE_NAMES = Object.fromEntries(
  DIET_BASES.filter((base) => !OPTIONAL_BASES.has(base)).map((base) => [camelKey(base), base]),
);

const EXPERIENCE_MODES = ['historical', 'current'];
const PLAYER_SOURCES = ['game_logs', 'player_pool'];
export const ROTATION_SOURCE = 'rotation';
const EXPERIENCE_SECTIONS = [
  'schedule',
  'participants',
  'season_defense',
  'last_15_defense',
  'injuries',
];
const MISSING_INPUT_PATTERN = new RegExp(
  `^(?:player_season_rate|(?:team_defense|player_diet):(?:${DEFENSE_BASES.join('|')}))$`,
);
const PLAY_TYPE_SLICES = new Set([
  'Transition',
  'Isolation',
  'PRBallHandler',
  'PRRollMan',
  'OffRebound',
  'Spotup',
  'Cut',
  'Handoff',
  'OffScreen',
  'Postup',
]);
// Turnovers forced and free-throw trips by play type (crf04/statsplus#416).
// Publications stored before the backfill hold neither, so either window's
// cell may be null while play types are available.
const PLAY_TYPE_MARKETS = {
  PTS: ['PTS', 'PA', 'PR', 'PRA'],
  POSS: ['PTS'],
  TOV: ['TOV'],
  FTT: ['FTA', 'FTM'],
};
const OPTIONAL_PLAY_TYPE_STATS = new Set(['TOV', 'FTT']);
const TWO_POINT_SHOT_ZONE_SLICES = new Set([
  'Restricted Area',
  'In The Paint (Non-RA)',
  'Mid-Range',
]);
const THREE_POINT_SHOT_ZONE_SLICES = new Set(['Corner 3', 'Above the Break 3']);
const SHOT_ZONE_SLICES = new Set([...TWO_POINT_SHOT_ZONE_SLICES, ...THREE_POINT_SHOT_ZONE_SLICES]);
const SHOT_TYPE_SLICES = new Set(['Catch and Shoot', 'Pullups', 'Less Than 10 ft']);
const ASSIST_LOCATION_SLICES = new Set([
  'Arc3Assists',
  'Corner3Assists',
  'AtRimAssists',
  'ShortMidRangeAssists',
  'LongMidRangeAssists',
]);
const REBOUND_TYPE_SLICES = new Set([
  'DefTwoPtRebounds',
  'DefThreePtRebounds',
  'FTDefRebounds',
  'OffTwoPtRebounds',
  'OffThreePtRebounds',
  'FTOffRebounds',
]);
const TRADITIONAL_MARKETS = {
  OPP_REB: ['REB', 'PR', 'RA', 'PRA'],
  OPP_TOV: ['TOV'],
  OPP_STL: ['STL', 'STKS'],
  OPP_BLK: ['BLK', 'STKS'],
  OPP_PTS: ['PTS', 'PA', 'PR', 'PRA'],
  OPP_AST: ['AST', 'PA', 'RA', 'PRA'],
  OPP_FGM: ['FGM'],
  OPP_FGA: ['FGA'],
  OPP_FG3M: ['3PM'],
  OPP_FG3A: ['FG3A'],
  OPP_FTM: ['FTM'],
  OPP_FTA: ['FTA'],
};
const TRADITIONAL_SLICES = new Set(Object.keys(TRADITIONAL_MARKETS));
const DEFENSIVE_COLUMN_KEYS = ['OPP_TOV', 'OPP_STL', 'OPP_BLK'];
// Stored windows hold only the defensive columns and OPP_REB, and none before
// OPP_REB existed, so any other Traditional row may lack a window's cell.
const OPTIONAL_TRADITIONAL_KEYS = new Set(
  Object.keys(TRADITIONAL_MARKETS).filter((key) => !DEFENSIVE_COLUMN_KEYS.includes(key)),
);
const ADDITIVE_SHEET_BASES = new Set([
  'play_types',
  'assist_locations',
  'traditional',
  'rebound_types',
]);

const canonicalSheetMarkets = (base, sliceKey, statKey) => {
  if (base === 'play_types') return PLAY_TYPE_MARKETS[statKey];
  if (base === 'shot_zones') {
    if (statKey === 'FGA') {
      return TWO_POINT_SHOT_ZONE_SLICES.has(sliceKey) ? ['FGA', 'FG2A'] : ['FGA', 'FG3A'];
    }
    return THREE_POINT_SHOT_ZONE_SLICES.has(sliceKey)
      ? ['PTS', '3PM', 'PA', 'PR', 'PRA']
      : ['PTS', 'PA', 'PR', 'PRA'];
  }
  if (base === 'shot_types') {
    return {
      PTS: ['PTS', 'PA', 'PR', 'PRA'],
      FG2M: ['PTS', 'PA', 'PR', 'PRA'],
      FG2A: ['FGA', 'FG2A'],
      FG3M: ['3PM', 'PTS', 'PA', 'PR', 'PRA'],
      FG3A: ['FGA', 'FG3A'],
      FGM: ['FGM'],
      FGA: ['FGA'],
    }[statKey];
  }
  if (base === 'assist_locations') return ['AST', 'PA', 'RA', 'PRA'];
  if (base === 'rebound_types') return ['REB', 'PR', 'RA', 'PRA'];
  return TRADITIONAL_MARKETS[statKey];
};

// A statsplus#407 backend scores FGM and FG2M from the shot rows, so their make
// rows also list those markets. Production still sends the shorter lists.
const scoreCoverageSheetMarkets = (base, sliceKey, statKey) => {
  if (base === 'shot_zones' && statKey === 'FGM') {
    return THREE_POINT_SHOT_ZONE_SLICES.has(sliceKey)
      ? ['PTS', '3PM', 'FGM', 'PA', 'PR', 'PRA']
      : ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA'];
  }
  if (base === 'shot_types') {
    return {
      FG2M: ['PTS', 'FGM', 'FG2M', 'PA', 'PR', 'PRA'],
      FG3M: ['3PM', 'PTS', 'FGM', 'PA', 'PR', 'PRA'],
    }[statKey];
  }
  return undefined;
};

// `markets` lists the Stat Categories whose Matchup Score reads the row, combos
// included (crf04/statsplus#117); every row's list is exact.
const expectedSheetMarkets = (base, sliceKey, statKey) =>
  [
    canonicalSheetMarkets(base, sliceKey, statKey),
    scoreCoverageSheetMarkets(base, sliceKey, statKey),
  ].filter(Boolean);

const OVERALL_SHOT_TYPE_STATS = ['PTS', 'FGM', 'FGA'];
const SHOT_TYPE_STATS = [...OVERALL_SHOT_TYPE_STATS, 'FG2M', 'FG2A', 'FG3M', 'FG3A'];

const decodeSheetIdentity = (base, key) => {
  let sliceKey;
  let statKey;
  if (base === 'assist_locations' || base === 'traditional' || base === 'rebound_types') {
    sliceKey = key;
    statKey = key;
  } else {
    const parts = key.split(':');
    if (parts.length !== 2 || !parts[0] || !parts[1]) throw invalid();
    [sliceKey, statKey] = parts;
  }
  const recognizedSlice =
    (base === 'play_types' && PLAY_TYPE_SLICES.has(sliceKey)) ||
    (base === 'shot_zones' && SHOT_ZONE_SLICES.has(sliceKey)) ||
    (base === 'shot_types' && SHOT_TYPE_SLICES.has(sliceKey)) ||
    (base === 'assist_locations' && ASSIST_LOCATION_SLICES.has(sliceKey)) ||
    (base === 'rebound_types' && REBOUND_TYPE_SLICES.has(sliceKey)) ||
    (base === 'traditional' && TRADITIONAL_SLICES.has(sliceKey));
  if (!recognizedSlice && ADDITIVE_SHEET_BASES.has(base)) return null;
  const valid =
    (base === 'play_types' &&
      PLAY_TYPE_SLICES.has(sliceKey) &&
      Object.hasOwn(PLAY_TYPE_MARKETS, statKey)) ||
    (base === 'shot_zones' && SHOT_ZONE_SLICES.has(sliceKey) && ['FGA', 'FGM'].includes(statKey)) ||
    (base === 'shot_types' &&
      SHOT_TYPE_SLICES.has(sliceKey) &&
      SHOT_TYPE_STATS.includes(statKey)) ||
    (base === 'assist_locations' && ASSIST_LOCATION_SLICES.has(sliceKey)) ||
    (base === 'rebound_types' && REBOUND_TYPE_SLICES.has(sliceKey)) ||
    (base === 'traditional' && TRADITIONAL_SLICES.has(sliceKey));
  if (!valid) throw invalid();
  return {
    sliceKey,
    acceptedMarkets: expectedSheetMarkets(base, sliceKey, statKey),
    // The overall shot-type rows, `<slice>:PTS` (crf04/statsplus#315) and
    // `<slice>:FGM|FGA` (crf04/statsplus#454), are validated but never shown:
    // the Matchup sheet renders the 2PT and 3PT makes and attempts only.
    // Play-type FT trips are validated but never shown either.
    hidden:
      (base === 'shot_types' && OVERALL_SHOT_TYPE_STATS.includes(statKey)) ||
      (base === 'play_types' && statKey === 'FTT'),
  };
};

const decodeRetrievedAt = (value) => {
  if (value === null) return null;
  const date = new Date(requireString(value));
  if (Number.isNaN(date.getTime())) throw invalid();
  return date.toISOString();
};

const SECTION_STATE_KEYS = ['status', 'source', 'context', 'unavailable_reason'];
// Additive Serving Season fields (crf04/statsplus#304). A trailing section's
// season differs from `as_of.season` and keeps its section's provenance.
const OPTIONAL_SECTION_STATE_KEYS = ['season', 'window_games'];
// The mode owns its evidence vocabulary. A completed season cannot be described
// as pregame, and a live slate cannot be described as hindsight, so a response
// that mixes them is incoherent rather than merely unusual.
const MODE_PLAYER_SOURCES = { historical: 'game_logs', current: 'player_pool' };
// Provenance is owned by the section, not the mode. Each section names the one
// source and context its own evidence can truthfully have. Historical Last-15
// and injuries describe archived pregame snapshots when any were captured.
const SECTION_PROVENANCE = {
  historical: {
    schedule: { source: 'event_catalog', context: 'completed_season_catalog' },
    participants: { source: 'player_game_logs', context: 'completed_season' },
    season_defense: { source: 'team_matchup_publication', context: 'completed_season' },
    last_15_defense: { source: 'team_matchup_publication', context: 'pregame' },
    injuries: { source: 'rotowire', context: 'pregame' },
  },
  current: {
    schedule: { source: 'event_catalog', context: 'current_season_catalog' },
    participants: { source: 'player_pool', context: 'posted_markets' },
    season_defense: { source: 'team_matchup_publication', context: 'pregame' },
    last_15_defense: { source: 'team_matchup_publication', context: 'pregame' },
    injuries: { source: 'rotowire', context: 'current' },
  },
};

// Only the schedule section carries collection provenance. It is immutable
// evidence of a completed season, never an age-based staleness signal.
const decodeExperienceSection = (section, name, mode) => {
  const allowedKeys = [
    ...SECTION_STATE_KEYS,
    ...OPTIONAL_SECTION_STATE_KEYS,
    ...(name === 'schedule' ? ['collected_at'] : []),
  ];
  if (
    !isRecord(section) ||
    SECTION_STATE_KEYS.some((key) => !Object.hasOwn(section, key)) ||
    Object.keys(section).some((key) => !allowedKeys.includes(key)) ||
    !['available', 'unavailable', 'missing'].includes(section.status) ||
    (section.source !== null && section.source !== SECTION_PROVENANCE[mode][name].source) ||
    (section.context !== null && section.context !== SECTION_PROVENANCE[mode][name].context) ||
    // An available section owns its evidence, so it must name where that
    // evidence came from and what it describes.
    (section.status === 'available'
      ? section.unavailable_reason !== null || section.source === null || section.context === null
      : typeof section.unavailable_reason !== 'string' || !section.unavailable_reason)
  ) {
    throw invalid();
  }
  return {
    status: section.status,
    source: section.source,
    context: section.context,
    unavailableReason: section.unavailable_reason,
    collectedAt: decodeRetrievedAt(section.collected_at ?? null),
    season: decodeSeason(section.season),
    windowGames: decodeWindowGames(section.window_games),
  };
};

// The rollout is backend-first, so an absent block means the pre-historical
// live contract rather than an unreadable response.
const decodeExperience = (experience) => {
  if (experience === undefined || experience === null) {
    return { mode: 'current', playerSource: 'player_pool', sections: null };
  }
  if (
    !isRecord(experience) ||
    !EXPERIENCE_MODES.includes(experience.mode) ||
    !PLAYER_SOURCES.includes(experience.player_source) ||
    experience.player_source !== MODE_PLAYER_SOURCES[experience.mode] ||
    !isRecord(experience.sections) ||
    Object.keys(experience.sections).sort().join() !== [...EXPERIENCE_SECTIONS].sort().join()
  ) {
    throw invalid();
  }
  return {
    mode: experience.mode,
    playerSource: experience.player_source,
    sections: Object.fromEntries(
      EXPERIENCE_SECTIONS.map((section) => [
        camelKey(section),
        decodeExperienceSection(experience.sections[section], section, experience.mode),
      ]),
    ),
  };
};

const decodeAvailabilityState = (value) => {
  if (
    !isRecord(value) ||
    !['available', 'unavailable', 'missing'].includes(value.status) ||
    (value.status === 'available'
      ? value.unavailable_reason !== null
      : typeof value.unavailable_reason !== 'string' || !value.unavailable_reason)
  ) {
    throw invalid();
  }
  return {
    status: value.status,
    unavailableReason: value.unavailable_reason,
    season: decodeSeason(value.season),
    windowGames: decodeWindowGames(value.window_games),
  };
};

const decodeSurfaceAvailability = (availability) => {
  if (!isRecord(availability)) throw invalid();
  return Object.fromEntries(
    presentBases(availability, DEFENSE_BASES).map((base) => {
      const windows = availability[base];
      if (
        !isRecord(windows) ||
        Object.keys(windows).sort().join() !== ['season', 'last_15'].sort().join()
      ) {
        throw invalid();
      }
      return [
        camelKey(base),
        {
          season: decodeAvailabilityState(windows.season),
          last15: decodeAvailabilityState(windows.last_15),
        },
      ];
    }),
  );
};

const decodeAvailableWindow = (value, availability, decode) => {
  if (availability.status === 'available') return decode(value);
  if (value !== null) throw invalid();
  return null;
};

const decodeSheetWindow = (value, availability, decode, base, key) => {
  const optional =
    (base === 'traditional' && OPTIONAL_TRADITIONAL_KEYS.has(key)) ||
    (base === 'play_types' && OPTIONAL_PLAY_TYPE_STATS.has(key.split(':')[1]));
  if (value === null && availability.status === 'available' && optional) return null;
  return decodeAvailableWindow(value, availability, decode);
};

const decodeWindowValue = (value) => {
  if (!isRecord(value)) throw invalid();
  return {
    allowedPer48: requireNumber(value.allowed_per_48),
    percentVsLeagueAverage: decodeRelativePercentage(value.percent_vs_league_average),
    sigmaDeviation: requireNumber(value.sigma_deviation),
    rank: requireNumber(value.rank),
  };
};

const decodeSheetRow = (row, availability, base) => {
  if (!isRecord(row)) throw invalid();
  const key = requireString(row.key);
  const identity = decodeSheetIdentity(base, key);
  if (identity === null) return null;
  const markets = requireStringList(row.markets);
  if (
    !identity.acceptedMarkets.some(
      (accepted) =>
        accepted.length === markets.length &&
        accepted.every((market, index) => market === markets[index]),
    )
  )
    throw invalid();
  const decoded = {
    key,
    sliceKey: identity.sliceKey,
    label: requireString(row.label),
    markets,
    season: decodeSheetWindow(row.season, availability.season, decodeWindowValue, base, key),
    last15: decodeSheetWindow(row.last_15, availability.last15, decodeWindowValue, base, key),
  };
  return identity.hidden ? null : decoded;
};

const decodeDefenseSheet = (sheet, surfaceAvailability) => {
  if (!isRecord(sheet)) throw invalid();
  return Object.fromEntries(
    presentBases(sheet, DEFENSE_BASES).map((base) => {
      const rows = sheet[base];
      if (!Array.isArray(rows) || !surfaceAvailability[camelKey(base)]) throw invalid();
      return [
        camelKey(base),
        rows
          .map((row) => decodeSheetRow(row, surfaceAvailability[camelKey(base)], base))
          .filter(Boolean),
      ];
    }),
  );
};

const decodeTeam = (team, surfaceAvailability) => {
  if (!isRecord(team) || !Number.isInteger(team.team_id)) throw invalid();
  return {
    teamId: team.team_id,
    tricode: requireString(team.tricode),
    name: requireString(team.name),
    defenseSheet: decodeDefenseSheet(team.defense_sheet, surfaceAvailability),
    defensiveColumns: decodeDefensiveColumns(
      team.defensive_columns,
      surfaceAvailability.traditional,
    ),
  };
};

const decodeDefensiveColumnWindow = (value) => {
  if (!isRecord(value)) throw invalid();
  return {
    per48: requireNumber(value.per_48),
    percentVsLeagueAverage: decodeRelativePercentage(value.percent_vs_league_average),
  };
};

function decodeDefensiveColumns(columns, availability) {
  if (!isRecord(columns) || DEFENSIVE_COLUMN_KEYS.some((key) => !isRecord(columns[key]))) {
    throw invalid();
  }
  return Object.fromEntries(
    DEFENSIVE_COLUMN_KEYS.map((key) => [
      key,
      {
        season: decodeAvailableWindow(
          columns[key].season,
          availability.season,
          decodeDefensiveColumnWindow,
        ),
        last15: decodeAvailableWindow(
          columns[key].last_15,
          availability.last15,
          decodeDefensiveColumnWindow,
        ),
      },
    ]),
  );
}

const decodeDietSeason = (season) => {
  if (!isRecord(season)) throw invalid();
  if (!Number.isInteger(season.games_played) || season.games_played <= 0) throw invalid();
  const share = requireNumber(season.share);
  const volume = requireNumber(season.volume);
  if (share < 0 || volume < 0) throw invalid();
  return {
    share,
    volume,
    gamesPlayed: season.games_played,
    volumeUnit: requireString(season.volume_unit),
    volumePerGame: volume / season.games_played,
    leagueAverageShare: requireNumberOrNull(season.league_average_share),
    sigmaDeviation: requireNumberOrNull(season.sigma_deviation),
  };
};

// A shot type's twos and threes, each its own share of all his FGA. Absent
// (an older backend) or null (no stored split) reads as no split.
const decodeShotValues = (shotValues) => {
  if (shotValues === undefined || shotValues === null) return null;
  if (!isRecord(shotValues)) throw invalid();
  return { 2: decodeDietSeason(shotValues['2']), 3: decodeDietSeason(shotValues['3']) };
};

const decodeDietShares = (dietShares) => {
  if (!isRecord(dietShares)) throw invalid();
  return Object.fromEntries(
    presentBases(dietShares, DIET_BASES).map((base) => {
      const entries = dietShares[base];
      if (!Array.isArray(entries)) throw invalid();
      return [
        camelKey(base),
        entries.map((entry) => {
          if (!isRecord(entry) || Object.hasOwn(entry, 'last_15') || !isRecord(entry.season)) {
            throw invalid();
          }
          return {
            key: requireString(entry.key),
            season: {
              ...decodeDietSeason(entry.season),
              ...(base === 'shot_types'
                ? { shotValues: decodeShotValues(entry.season.shot_values) }
                : {}),
            },
          };
        }),
      ];
    }),
  );
};

const decodeCategoryList = (value) => {
  const categories = requireStringList(value);
  if (
    new Set(categories).size !== categories.length ||
    categories.some((category) => !MARKET_CATEGORIES.has(category))
  ) {
    throw invalid();
  }
  return categories;
};

// The focal line has one shape. The matchup and selection responses only differ
// in which rejection they raise, so they share this translation.
const decodeFocalLine = (line, statCategories, { fail, requireText, requireValue }) => {
  if (line === null || line === undefined) return null;
  if (!isRecord(line) || !isRecord(line.stats)) throw fail();
  if (statCategories.some((category) => !Object.hasOwn(line.stats, category))) throw fail();
  return {
    gameId: requireText(line.game_id),
    gameDate: requireText(line.game_date),
    matchup: requireText(line.matchup),
    minutes: requireValue(line.minutes),
    stats: Object.fromEntries(
      Object.entries(line.stats).map(([category, value]) => [category, requireValue(value)]),
    ),
  };
};

const decodeFocalGameLine = (line, statCategories) =>
  decodeFocalLine(line, statCategories, {
    fail: invalid,
    requireText: requireString,
    requireValue: requireNumber,
  });

/*
 * His last five Evidence-season games and his season average per stat
 * (crf04/statsplus#395). Both are additive: an older backend omits them, which
 * reads as not served (null), never as no games. A historical row's evidence
 * runs past its own game, so it may only carry them empty.
 */
const decodeLastFiveGames = (games, statCategories, historical) => {
  if (games === undefined) return null;
  if (!Array.isArray(games) || games.length > 5 || (historical && games.length > 0)) {
    throw invalid();
  }
  const decoded = games.map((game) => {
    if (!isRecord(game)) throw invalid();
    return decodeFocalGameLine(game, statCategories);
  });
  // Oldest first by date, then game id, each on a real calendar date.
  const before = (a, b) =>
    a.gameDate < b.gameDate || (a.gameDate === b.gameDate && a.gameId < b.gameId);
  if (
    decoded.some(
      (game, index) =>
        !isCalendarDate(game.gameDate) || (index > 0 && !before(decoded[index - 1], game)),
    )
  ) {
    throw invalid();
  }
  return decoded;
};

const decodeSeasonAverages = (averages, statCategories, historical) => {
  if (averages === undefined) return null;
  if (!isRecord(averages) || (historical && Object.keys(averages).length > 0)) throw invalid();
  return Object.fromEntries(
    Object.entries(averages).map(([category, value]) => {
      if (!statCategories.includes(category) || requireNumber(value) < 0) throw invalid();
      return [category, value];
    }),
  );
};

const DAY_MS = 24 * 60 * 60 * 1000;

// A date fence is only meaningful over real calendar dates, so a string that
// merely looks sortable is not one.
const isCalendarDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

// A game's local calendar date is either the UTC date of its tip or the day
// before it, for every North American time zone the league plays in.
const focalDateFits = (gameDate, scheduledAt) => {
  if (!isCalendarDate(gameDate)) return false;
  const utcDate = scheduledAt.slice(0, 10);
  const dayBefore = new Date(new Date(`${utcDate}T00:00:00Z`).getTime() - DAY_MS)
    .toISOString()
    .slice(0, 10);
  return gameDate === utcDate || gameDate === dayBefore;
};

const decodePlayer = (player, experience, game) => {
  if (!isRecord(player) || !Number.isInteger(player.team_id)) throw invalid();
  if (!Array.isArray(player.last_10_minutes)) throw invalid();
  // A participant played for one of this game's two teams, under the identity
  // the game header records for it.
  const tricode = requireString(player.tricode);
  const focalTeam = [game.away, game.home].find((team) => team.teamId === player.team_id);
  if (!focalTeam || focalTeam.tricode !== tricode) throw invalid();
  // A participant cannot claim a different source than its own experience,
  // except a Rotation Player beside a Player Pool (crf04/statsplus#459): listed
  // for his recent minutes, with no line in CourtAI's books.
  const playerSource = player.player_source ?? experience.playerSource;
  const rotation = playerSource === ROTATION_SOURCE && experience.playerSource === 'player_pool';
  if (
    !rotation &&
    (!PLAYER_SOURCES.includes(playerSource) || playerSource !== experience.playerSource)
  )
    throw invalid();
  const gameLogSourced = playerSource === 'game_logs';
  const postedMarkets = decodeCategoryList(player.posted_markets);
  // A game-log participant or a Rotation Player carries no posted-market claim at all.
  const unposted = gameLogSourced || rotation;
  if (unposted ? postedMarkets.length !== 0 : postedMarkets.length === 0) throw invalid();
  const statCategories =
    player.stat_categories === undefined
      ? postedMarkets
      : decodeCategoryList(player.stat_categories);
  if (statCategories.length === 0 && !rotation) throw invalid();
  // Current-mode categories are the posted markets. Keeping them identical is
  // what lets the live Player Pool controls and selection stay unchanged.
  if (!gameLogSourced && statCategories.join() !== postedMarkets.join()) throw invalid();
  if (unposted && (!isRecord(player.provenance) || Object.keys(player.provenance).length))
    throw invalid();
  const focalGameLine = decodeFocalGameLine(player.focal_game_line, statCategories);
  // A historical participant always has a focal line; a pool player never does.
  // The line is evidence about this game, so its game, matchup identity, and
  // date must all be this game's.
  if (gameLogSourced ? focalGameLine === null : focalGameLine !== null) throw invalid();
  const isHome = focalTeam.teamId === game.home.teamId;
  const opposingTeam = isHome ? game.away : game.home;
  const expectedMatchup = `${tricode} ${isHome ? 'vs.' : '@'} ${opposingTeam.tricode}`;
  if (
    focalGameLine !== null &&
    (focalGameLine.gameId !== game.gameId ||
      focalGameLine.matchup !== expectedMatchup ||
      !focalDateFits(focalGameLine.gameDate, game.scheduledAt))
  ) {
    throw invalid();
  }
  const provenance = unposted ? {} : decodeProvenance(player.provenance, postedMarkets);
  const decodedLines = decodeLines(player.lines, provenance);
  return {
    id: requireInteger(player.canonical_id),
    name: requireString(player.name),
    teamId: player.team_id,
    tricode,
    playerSource,
    postedMarkets,
    statCategories,
    provenance,
    lines: decodedLines,
    bookLines: decodeBookLines(player.book_lines),
    linePrices: decodeLinePrices(player.line_prices, decodedLines),
    focalGameLine,
    seasonScoring: player.season_scoring === null ? null : requireNumber(player.season_scoring),
    lastFiveGames: decodeLastFiveGames(player.last_five_games, statCategories, gameLogSourced),
    seasonAverages: decodeSeasonAverages(player.season_averages, statCategories, gameLogSourced),
    last10Minutes: player.last_10_minutes.map(requireNumber),
    dietShares: decodeDietShares(player.diet_shares),
    injuryBadgeRef:
      player.injury_badge_ref === null ? null : requireString(player.injury_badge_ref),
    scores: decodeScores(player.scores, statCategories, gameLogSourced),
  };
};

/*
 * A provider's posted line per market, the standard full-game number. The field
 * is additive, so a row from a backend that does not send it reads as no lines
 * rather than an unreadable response. A line can only exist where that provider
 * posts the market, and a line is a count: never negative, never non-finite.
 */
function decodeLines(lines, provenance) {
  if (lines === undefined) return {};
  if (!isRecord(lines)) throw invalid();
  return Object.fromEntries(
    Object.entries(lines).map(([provider, markets]) => {
      if (!isRecord(markets)) throw invalid();
      const posted = Object.hasOwn(provenance, provider) ? provenance[provider] : [];
      return [
        provider,
        Object.fromEntries(
          Object.entries(markets).map(([market, value]) => {
            if (!posted.includes(market) || requireNumber(value) < 0) throw invalid();
            return [market, value];
          }),
        ),
      ];
    }),
  );
}

function decodeProvenance(provenance, postedMarkets) {
  if (!isRecord(provenance) || Object.keys(provenance).length === 0) throw invalid();
  const decoded = Object.fromEntries(
    Object.entries(provenance).map(([provider, markets]) => {
      if (!provider || !Array.isArray(markets) || markets.length === 0) throw invalid();
      const categories = requireStringList(markets);
      if (categories.some((market) => !postedMarkets.includes(market))) throw invalid();
      return [provider, categories];
    }),
  );
  if (
    postedMarkets.some(
      (market) => !Object.values(decoded).some((markets) => markets.includes(market)),
    )
  ) {
    throw invalid();
  }
  return decoded;
}

// Sportsbook quotes ride beside provenance, not inside it: a book can post a
// market no DFS provider does, so nothing here is checked against the posted
// markets. The contract (statsplus#185 section 4) makes the key required, with
// {} for no books, so a missing key is rejected like any other malformed field.
const BOOK_LINE_MARKETS = [
  'PTS',
  'REB',
  'AST',
  '3PM',
  'PRA',
  'PR',
  'PA',
  'RA',
  ...SHOOTING_MARKETS,
  // BestBook's steals, blocks, stocks and turnovers (crf04/statsplus#544).
  'STL',
  'BLK',
  'STKS',
  'TOV',
];
const requireBoolean = (value) => {
  if (typeof value !== 'boolean') throw invalid();
  return value;
};
const requirePrice = (value) => (value === null ? null : requireInteger(value));

function decodeBookLines(bookLines) {
  if (!isRecord(bookLines)) throw invalid();
  return Object.fromEntries(
    Object.entries(bookLines).map(([market, quote]) => {
      if (!BOOK_LINE_MARKETS.includes(market) || !isRecord(quote) || !Array.isArray(quote.books)) {
        throw invalid();
      }
      return [
        market,
        {
          asOf: requireString(quote.as_of),
          closing: requireBoolean(quote.closing),
          books: quote.books.map((book) => {
            if (!isRecord(book)) throw invalid();
            const line = requireNumber(book.line);
            if (line < 0) throw invalid();
            return {
              book: requireString(book.book),
              line,
              over: requirePrice(book.over),
              under: requirePrice(book.under),
              updatedAt: requireString(book.updated_at),
              // Additive (crf04/statsplus#496): an older backend sends no flag.
              stale: book.stale === undefined ? false : requireBoolean(book.stale),
              bestOver: requireBoolean(book.best_over),
              bestUnder: requireBoolean(book.best_under),
            };
          }),
        },
      ];
    }),
  );
}

/*
 * Per-pick Over and Under prices from the providers whose price sits on one
 * pick, beside the line they price. A price exists only where that provider's
 * line does, and a side nobody prices is null, never both. The field is
 * additive, so an absent one reads as no prices, and a provider this build
 * does not know is skipped: the backend can add one before this build ships.
 */
const LINE_PRICE_PROVIDERS = ['underdog', 'novig', 'polymarket', 'kalshi', 'dabble'];

function decodeLinePrices(linePrices, lines) {
  if (linePrices === undefined) return {};
  if (!isRecord(linePrices)) throw invalid();
  return Object.fromEntries(
    Object.entries(linePrices)
      .filter(([provider]) => LINE_PRICE_PROVIDERS.includes(provider))
      .map(([provider, markets]) => {
        if (!isRecord(markets)) throw invalid();
        const posted = Object.hasOwn(lines, provider) ? lines[provider] : {};
        return [
          provider,
          Object.fromEntries(
            Object.entries(markets).map(([market, sides]) => {
              if (!Object.hasOwn(posted, market) || !isRecord(sides)) throw invalid();
              const over = requirePrice(sides.over);
              const under = requirePrice(sides.under);
              if (over === null && under === null) throw invalid();
              return [market, { over, under }];
            }),
          ),
        ];
      }),
  );
}

const decodeLeagueRowWindow = (value) => {
  if (!isRecord(value)) throw invalid();
  return {
    averageAllowedPer48: requireNumber(value.average_allowed_per_48),
    sigma: requireNumber(value.sigma),
  };
};

const decodeLeague = (league) => {
  if (
    !isRecord(league) ||
    !isRecord(league.defense_sheet) ||
    !isRecord(league.defensive_columns) ||
    !isRecord(league.surface_availability)
  ) {
    throw invalid();
  }
  const surfaceAvailability = decodeSurfaceAvailability(league.surface_availability);
  const defenseSheet = Object.fromEntries(
    presentBases(league.defense_sheet, DEFENSE_BASES).map((base) => {
      const rows = league.defense_sheet[base];
      if (!Array.isArray(rows) || !surfaceAvailability[camelKey(base)]) throw invalid();
      const decodedRows = rows
        .map((row) => {
          if (!isRecord(row)) throw invalid();
          const key = requireString(row.key);
          const identity = decodeSheetIdentity(base, key);
          if (identity === null) return null;
          const decoded = {
            key,
            sliceKey: identity.sliceKey,
            season: decodeSheetWindow(
              row.season,
              surfaceAvailability[camelKey(base)].season,
              decodeLeagueRowWindow,
              base,
              key,
            ),
            last15: decodeSheetWindow(
              row.last_15,
              surfaceAvailability[camelKey(base)].last15,
              decodeLeagueRowWindow,
              base,
              key,
            ),
          };
          return identity.hidden ? null : decoded;
        })
        .filter(Boolean);
      if (new Set(decodedRows.map((row) => row.key)).size !== decodedRows.length) throw invalid();
      return [camelKey(base), decodedRows];
    }),
  );
  const defensiveColumns = Object.fromEntries(
    DEFENSIVE_COLUMN_KEYS.map((key) => {
      const column = league.defensive_columns[key];
      if (!isRecord(column)) throw invalid();
      const decodeWindow = (value) => {
        if (!isRecord(value)) throw invalid();
        return {
          averagePer48: requireNumber(value.average_per_48),
          sigma: requireNumber(value.sigma),
        };
      };
      return [
        key,
        {
          season: decodeAvailableWindow(
            column.season,
            surfaceAvailability.traditional.season,
            decodeWindow,
          ),
          last15: decodeAvailableWindow(
            column.last_15,
            surfaceAvailability.traditional.last15,
            decodeWindow,
          ),
        },
      ];
    }),
  );
  if (
    Object.keys(league.defensive_columns).sort().join() !== [...DEFENSIVE_COLUMN_KEYS].sort().join()
  ) {
    throw invalid();
  }
  return { defenseSheet, defensiveColumns, surfaceAvailability };
};

const validateLeagueCoverage = (league, teams) => {
  for (const [base, leagueRows] of Object.entries(league.defenseSheet)) {
    const leagueKeys = new Set(leagueRows.map((row) => row.key));
    const teamKeys = new Set(
      teams.flatMap((team) => (team.defenseSheet[base] ?? []).map((row) => row.key)),
    );
    if ([...teamKeys].some((key) => !leagueKeys.has(key))) {
      throw invalid();
    }
  }
};

const validateStructuralZeroPercentages = (league, teams) => {
  for (const team of teams) {
    for (const [base, rows] of Object.entries(team.defenseSheet)) {
      if (!league.defenseSheet[base]) throw invalid();
      const leagueRows = new Map(league.defenseSheet[base].map((row) => [row.key, row]));
      for (const row of rows) {
        for (const windowKey of ['season', 'last15']) {
          const value = row[windowKey];
          if (value?.percentVsLeagueAverage !== null) continue;
          const leagueValue = leagueRows.get(row.key)?.[windowKey];
          if (value.allowedPer48 !== 0 && (!leagueValue || leagueValue.averageAllowedPer48 !== 0)) {
            throw invalid();
          }
        }
      }
    }
    for (const [key, windows] of Object.entries(team.defensiveColumns)) {
      for (const windowKey of ['season', 'last15']) {
        const value = windows[windowKey];
        if (value?.percentVsLeagueAverage !== null) continue;
        const leagueValue = league.defensiveColumns[key][windowKey];
        if (value.per48 !== 0 && (!leagueValue || leagueValue.averagePer48 !== 0)) {
          throw invalid();
        }
      }
    }
  }
};

const decodeScoreCell = (cell) => {
  if (!isRecord(cell) || typeof cell.thin !== 'boolean') throw invalid();
  return { value: requireNumber(cell.value), thin: cell.thin };
};

// The inputs each defensive market's score may read. TOV gains Play types
// (crf04/statsplus#416); a backend that predates it sends Traditional alone.
const DEFENSIVE_SCORE_BASES = {
  TOV: ['traditional', 'play_types'],
  STL: ['traditional'],
  BLK: ['traditional'],
  STKS: ['traditional'],
};

const decodeScoreWindow = (window, market, historical) => {
  if (!isRecord(window) || !isRecord(window.components)) throw invalid();
  const defensive = Object.hasOwn(DEFENSIVE_SCORE_BASES, market);
  const componentBases = Object.keys(window.components);
  if (
    componentBases.some((base) => !DEFENSE_BASES.includes(base)) ||
    (defensive && componentBases.some((base) => !DEFENSIVE_SCORE_BASES[market].includes(base)))
  )
    throw invalid();
  const missingInputs =
    window.missing_inputs === undefined ? [] : requireStringList(window.missing_inputs);
  if (
    new Set(missingInputs).size !== missingInputs.length ||
    missingInputs.some((input) => !MISSING_INPUT_PATTERN.test(input))
  ) {
    throw invalid();
  }
  const componentCount = componentBases.length;
  // A historical window may show its components while withholding a Blend the
  // score contract could not complete, and names what was missing. It may never
  // present a Blend as complete while naming a missing input.
  const withheldBlend = historical && window.blend === null && missingInputs.length > 0;
  const validOffensiveBlend =
    componentCount === 0 ? window.blend === null : isRecord(window.blend) || withheldBlend;
  // A defensive Blend restates its one component (statsplus#407), and a backend
  // that predates it omits the Blend. Two components always carry their Blend.
  const validDefensiveBlend =
    componentCount > 1 ? isRecord(window.blend) : window.blend == null || componentCount === 1;
  if (!(defensive ? validDefensiveBlend : validOffensiveBlend)) throw invalid();
  if (historical && isRecord(window.blend) && missingInputs.length > 0) throw invalid();
  // A withheld historical score has to say what it was missing, or the page has
  // nothing truthful to explain the gap with.
  const withheldScore = defensive ? componentCount === 0 : window.blend === null;
  if (historical && withheldScore && missingInputs.length === 0) throw invalid();
  return {
    components: Object.fromEntries(
      Object.entries(window.components).map(([base, cell]) => [
        camelKey(base),
        decodeScoreCell(cell),
      ]),
    ),
    blend: window.blend == null ? null : decodeScoreCell(window.blend),
    missingInputs,
  };
};

// The Matchup scores every market it can, a superset of the categories it
// holds a line for (statsplus#457), so a posted market always has a score row.
function decodeScores(scores, statCategories, historical) {
  if (!isRecord(scores)) throw invalid();
  const markets = Object.keys(scores);
  if (
    statCategories.some((category) => !Object.hasOwn(scores, category)) ||
    markets.some(
      (category) =>
        !MARKET_CATEGORIES.has(category) ||
        !isRecord(scores[category]) ||
        Object.keys(scores[category]).sort().join() !== ['season', 'last_15'].sort().join(),
    )
  ) {
    throw invalid();
  }
  const windows = markets.map((category) => [
    category,
    {
      season: decodeScoreWindow(scores[category].season, category, historical),
      last15: decodeScoreWindow(scores[category].last_15, category, historical),
    },
  ]);
  const unscored = ({ season, last15 }) =>
    [season, last15].every(
      (window) =>
        Object.keys(window.components).length === 0 &&
        window.blend === null &&
        window.missingInputs.length === 0,
    );
  return Object.fromEntries(
    windows.filter(
      ([category, scoreWindows]) =>
        !(SHOOTING_MARKETS.includes(category) && unscored(scoreWindows)),
    ),
  );
}

const decodeFreshnessSurface = (surface, surfaceName) => {
  if (!isRecord(surface) || !isStatusAllowed(surface.status, surfaceName)) throw invalid();
  const retrievedAt = decodeRetrievedAt(surface.retrieved_at ?? null);
  if (!retrievedAt && !statusAllowsNullRetrievedAt(surface.status)) throw invalid();
  return {
    status: surface.status,
    retrievedAt,
  };
};

const decodeFreshness = (freshness) => {
  if (!isRecord(freshness) || !isRecord(freshness.schedule) || !isRecord(freshness.pool)) {
    throw invalid();
  }
  const scheduleRetrievedAt = decodeRetrievedAt(freshness.schedule.retrieved_at ?? null);
  let schedule;
  if (freshness.schedule.status === undefined) {
    if (!scheduleRetrievedAt) throw invalid();
    schedule = {
      status: deriveScheduleStatus(scheduleRetrievedAt),
      retrievedAt: scheduleRetrievedAt,
    };
  } else {
    schedule = decodeFreshnessSurface(freshness.schedule, 'schedule');
  }
  if (!isRecord(freshness.pool.providers)) throw invalid();
  const providers = Object.entries(freshness.pool.providers).map(([name, surface]) => ({
    name: requireString(name),
    ...decodeFreshnessSurface(surface, 'pool'),
  }));
  let pool;
  if (freshness.pool.status === undefined) {
    const status = derivePoolStatusFromProviders(providers);
    if (!status) throw invalid();
    const retrievedAt =
      decodeRetrievedAt(freshness.pool.retrieved_at ?? null) ||
      providers
        .map((provider) => provider.retrievedAt)
        .filter(Boolean)
        .sort()
        .at(0) ||
      null;
    pool = { status, retrievedAt, providers };
  } else {
    pool = { ...decodeFreshnessSurface(freshness.pool, 'pool'), providers };
  }
  return {
    schedule,
    pool,
    stats: decodeFreshnessSurface(freshness.stats, 'stats'),
    injuries: decodeFreshnessSurface(freshness.injuries, 'injuries'),
  };
};

const decodeGameTeam = (team) => {
  if (!isRecord(team) || !Number.isInteger(team.team_id)) throw invalid();
  const targetablePlayerCount = team.targetable_player_count ?? null;
  if (targetablePlayerCount !== null && !Number.isInteger(targetablePlayerCount)) throw invalid();
  return {
    teamId: team.team_id,
    tricode: requireString(team.tricode),
    name: requireString(team.name),
    targetablePlayerCount,
  };
};

const decodeGame = (game) => {
  if (
    !isRecord(game) ||
    !isRecord(game.status) ||
    !['scheduled', 'postponed', 'final'].includes(game.status.state) ||
    typeof game.preseason !== 'boolean'
  ) {
    throw invalid();
  }
  const scheduledAt = new Date(requireString(game.scheduled_at));
  if (Number.isNaN(scheduledAt.getTime())) throw invalid();
  return {
    gameId: requireString(game.game_id),
    away: decodeGameTeam(game.away_team),
    home: decodeGameTeam(game.home_team),
    scheduledAt: scheduledAt.toISOString(),
    status: game.status.state,
    statusLabel: game.status.label ? requireString(game.status.label) : null,
    classification: game.classification ? requireString(game.classification) : null,
    preseason: game.preseason,
  };
};

const decodeInjuryEntry = (entry) => {
  if (!isRecord(entry)) throw invalid();
  if (
    entry.canonical_status !== null &&
    !['Probable', 'Questionable', 'Doubtful', 'Out'].includes(entry.canonical_status)
  ) {
    throw invalid();
  }
  return {
    id: requireString(entry.entry_id),
    sourcePlayerId: entry.source_player_id === null ? null : requireString(entry.source_player_id),
    playerId: entry.canonical_player_id === null ? null : requireInteger(entry.canonical_player_id),
    playerName: requireString(entry.source_player_name),
    teamId: requireInteger(entry.team_id),
    tricode: requireString(entry.tricode),
    status: entry.canonical_status,
    rawStatus: entry.raw_status || null,
    reason: requireString(entry.reason),
    sourceUrl: requireString(entry.source_url),
  };
};

const decodeInjuries = (injuries, matchupTeams) => {
  if (!isRecord(injuries) || !['fresh', 'stale', 'unavailable'].includes(injuries.status)) {
    throw invalid();
  }
  if (!Object.hasOwn(injuries, 'unavailable_reason') || !Object.hasOwn(injuries, 'retrieved_at')) {
    throw invalid();
  }
  const unavailableReasons = ['disabled', 'permission_required', 'fetch_failed', null];
  if (
    !unavailableReasons.includes(injuries.unavailable_reason) ||
    (injuries.status === 'unavailable' && injuries.unavailable_reason === null) ||
    (injuries.status !== 'unavailable' && injuries.unavailable_reason !== null)
  ) {
    throw invalid();
  }
  if (
    !Array.isArray(injuries.teams) ||
    (injuries.status === 'unavailable'
      ? ![0, matchupTeams.length].includes(injuries.teams.length)
      : injuries.teams.length !== matchupTeams.length)
  ) {
    throw invalid();
  }
  const expectedTeams = new Map(matchupTeams.map((team) => [team.teamId, team.tricode]));
  const seenTeams = new Set();
  return {
    status: injuries.status,
    unavailableReason: injuries.unavailable_reason || null,
    retrievedAt: decodeRetrievedAt(injuries.retrieved_at),
    source: requireString(injuries.source),
    sourceUrl: requireString(injuries.source_url),
    teams: injuries.teams.map((team) => {
      if (
        !isRecord(team) ||
        !Array.isArray(team.entries) ||
        !Number.isInteger(team.team_id) ||
        team.submission_state !== 'unknown'
      )
        throw invalid();
      const tricode = requireString(team.tricode);
      if (seenTeams.has(team.team_id) || expectedTeams.get(team.team_id) !== tricode) {
        throw invalid();
      }
      seenTeams.add(team.team_id);
      const entries = team.entries.map(decodeInjuryEntry);
      if (entries.some((entry) => entry.teamId !== team.team_id || entry.tricode !== tricode)) {
        throw invalid();
      }
      return {
        teamId: team.team_id,
        tricode,
        submissionState: team.submission_state,
        entries,
      };
    }),
  };
};

// A defense section speaks for one window's Surfaces and for nothing else, so
// each window's section status must agree with what that window delivered.
const validateSectionSurfaces = (sections, surfaceAvailability) => {
  [
    ['season', sections.seasonDefense],
    ['last15', sections.last15Defense],
  ].forEach(([windowKey, section]) => {
    const delivered = Object.values(surfaceAvailability).some(
      (windows) => windows[windowKey].status === 'available',
    );
    if (delivered !== (section.status === 'available')) throw invalid();
  });
};

export const decodeMatchup = (data) => {
  if (
    !isRecord(data) ||
    !isRecord(data.game) ||
    !Array.isArray(data.teams) ||
    data.teams.length !== 2 ||
    !Array.isArray(data.players)
  ) {
    throw invalid();
  }
  const league = decodeLeague(data.league);
  const teams = data.teams.map((team) => decodeTeam(team, league.surfaceAvailability));
  validateLeagueCoverage(league, teams);
  validateStructuralZeroPercentages(league, teams);
  const injuries = decodeInjuries(data.injuries, teams);
  const freshness = decodeFreshness(data.freshness);
  if (
    freshness.injuries.status !== injuries.status ||
    freshness.injuries.retrievedAt !== injuries.retrievedAt
  )
    throw invalid();
  const experience = decodeExperience(data.experience);
  const game = decodeGame(data.game);
  // The sheets the toggle switches between are this game's own two teams, under
  // the identities the game header records. Their delivered order is the live
  // contract's business; only a historical response is held to away-then-home.
  const focalTeams = [game.away, game.home];
  if (
    teams.some(
      (team) =>
        !focalTeams.some((focal) => focal.teamId === team.teamId && focal.tricode === team.tricode),
    ) ||
    new Set(teams.map((team) => team.teamId)).size !== teams.length ||
    (experience.mode === 'historical' &&
      teams.some((team, index) => team.teamId !== focalTeams[index].teamId))
  ) {
    throw invalid();
  }
  // Historical mode describes a completed, non-postponed Regular Season game.
  // The mode itself stays backend-declared; only its coherence is checked.
  if (experience.mode === 'historical' && (game.status !== 'final' || game.preseason)) {
    throw invalid();
  }
  if (experience.sections) validateSectionSurfaces(experience.sections, league.surfaceAvailability);
  const players = data.players.map((player) => decodePlayer(player, experience, game));
  // One game is focal, so every participant's line has to date it the same way.
  const focalDates = new Set(
    players.map((player) => player.focalGameLine?.gameDate).filter(Boolean),
  );
  if (focalDates.size > 1) throw invalid();
  if (data.as_of !== undefined && !isRecord(data.as_of)) throw invalid();
  const asOfSeason = decodeSeason(data.as_of?.season);
  const seasonContext = decodeSeasonContext(data.season_context);
  // `as_of.season` is the Published Season, so the two cannot disagree.
  if (seasonContext && asOfSeason && seasonContext.publishedSeason !== asOfSeason) throw invalid();
  return {
    game,
    experience,
    league,
    teams,
    players,
    injuries,
    freshness,
    asOfSeason,
    seasonContext,
    trailing: decodeTrailing(data.trailing),
  };
};

// `season` is an explicit Evidence season (crf04/statsplus#330); the default
// is never named, so an omitted-season request is exactly today's.
export const fetchMatchup = async (gameId, { signal, season } = {}) => {
  const response = await apiClient
    .get(getApiUrl('MATCHUP'), {
      params: { game_id: gameId, ...(season ? { season } : {}) },
      signal,
    })
    .catch((error) => {
      throw seasonRefusalOr(error);
    });
  // The player sheet's matchup card reads the response itself, as the Player Profile's does.
  return { ...decodeMatchup(response.data), response: response.data };
};

const decodeSelectionStatMap = (value, markets) => {
  if (!isRecord(value) || markets.some((market) => !(market in value))) throw selectionInvalid();
  return Object.fromEntries(
    Object.entries(value).map(([key, number]) => {
      if (typeof number !== 'number' || !Number.isFinite(number)) throw selectionInvalid();
      return [key, number];
    }),
  );
};

const decodeLogLine = (line, markets, focalGame) => {
  if (!isRecord(line)) throw selectionInvalid();
  if (!['game', 'average'].includes(line.row_type)) throw selectionInvalid();
  const average = line.row_type === 'average';
  if (
    (average && (line.game_date !== null || line.matchup !== null)) ||
    (!average && (typeof line.game_date !== 'string' || typeof line.matchup !== 'string'))
  ) {
    throw selectionInvalid();
  }
  // A pregame sample is strictly earlier than the game it contextualizes, which
  // is what excludes the focal game itself rather than a flag claiming so.
  if (
    !average &&
    focalGame &&
    (!isCalendarDate(line.game_date) || line.game_date >= focalGame.gameDate)
  ) {
    throw selectionInvalid();
  }
  return {
    date: line.game_date,
    matchup: average ? null : requireSelectionString(line.matchup),
    minutes: requireSelectionNumber(line.minutes),
    stats: decodeSelectionStatMap(line.stats, markets),
    deltas: decodeSelectionStatMap(line.deltas, markets),
    average,
  };
};

const decodeLogTable = (table, markets, focalGame) => {
  if (!isRecord(table) || !Array.isArray(table.rows) || typeof table.thin !== 'boolean')
    throw selectionInvalid();
  const rows = table.rows.map((row) => decodeLogLine(row, markets, focalGame));
  if (rows.some((row, index) => row.average && index !== rows.length - 1)) {
    throw selectionInvalid();
  }
  if (rows.length > 0 && (!rows.at(-1).average || rows.filter((row) => row.average).length !== 1)) {
    throw selectionInvalid();
  }
  return {
    rows,
    thin: table.thin,
  };
};

const decodeFocalGame = (focalGame, statCategories) =>
  decodeFocalLine(focalGame, statCategories, {
    fail: selectionInvalid,
    requireText: requireSelectionString,
    requireValue: requireSelectionNumber,
  });

// The dossier's separation labels are driven by these fields, so a response
// that mislabels them would silently drop a required disclosure.
const SELECTION_MODE_CONTRACT = {
  historical: {
    focalGame: true,
    samplesContext: 'pregame',
    excludesFocalGame: true,
    baselineContext: 'completed_season',
    hindsight: true,
  },
  current: {
    focalGame: false,
    samplesContext: 'season_to_date',
    excludesFocalGame: false,
    baselineContext: 'season_to_date',
    hindsight: false,
  },
};

const decodeSelectionExperience = (experience, statCategories, expected) => {
  if (experience === undefined || experience === null) {
    // A historical dossier must carry its own evidence, or its strict-before
    // and hindsight disclosures would silently disappear.
    if (expected.mode === 'historical') throw selectionInvalid();
    return null;
  }
  if (
    !isRecord(experience) ||
    !EXPERIENCE_MODES.includes(experience.mode) ||
    (expected.mode !== undefined && experience.mode !== expected.mode) ||
    experience.player_source !== MODE_PLAYER_SOURCES[experience.mode] ||
    !isRecord(experience.samples) ||
    !isRecord(experience.baseline) ||
    typeof experience.samples.excludes_focal_game !== 'boolean' ||
    typeof experience.baseline.hindsight !== 'boolean'
  ) {
    throw selectionInvalid();
  }
  const required = SELECTION_MODE_CONTRACT[experience.mode];
  if (
    isRecord(experience.focal_game) !== required.focalGame ||
    experience.samples.context !== required.samplesContext ||
    experience.samples.excludes_focal_game !== required.excludesFocalGame ||
    experience.baseline.context !== required.baselineContext ||
    experience.baseline.hindsight !== required.hindsight
  ) {
    throw selectionInvalid();
  }
  const focalGame = decodeFocalGame(experience.focal_game, statCategories);
  if (focalGame !== null && !isCalendarDate(focalGame.gameDate)) throw selectionInvalid();
  // The dossier contextualizes the focal game the client asked about, and it
  // cannot contradict the participant's own line for that game.
  if (focalGame !== null && expected.gameId !== undefined && focalGame.gameId !== expected.gameId) {
    throw selectionInvalid();
  }
  const line = expected.focalGameLine;
  if (
    focalGame !== null &&
    line &&
    (focalGame.gameId !== line.gameId ||
      focalGame.gameDate !== line.gameDate ||
      focalGame.matchup !== line.matchup ||
      focalGame.minutes !== line.minutes ||
      Object.entries(line.stats).some(
        ([category, value]) =>
          focalGame.stats[category] !== undefined && focalGame.stats[category] !== value,
      ))
  ) {
    throw selectionInvalid();
  }
  return {
    mode: experience.mode,
    playerSource: experience.player_source,
    focalGame,
    samples: {
      context: requireSelectionString(experience.samples.context),
      excludesFocalGame: experience.samples.excludes_focal_game,
    },
    baseline: {
      context: requireSelectionString(experience.baseline.context),
      hindsight: experience.baseline.hindsight,
    },
  };
};

// `expected` binds the response to the matchup the client asked about: the
// game it must contextualize, and the experience it must disclose.
export const decodeMatchupSelection = (data, statCategories, expectedPlayerId, expected = {}) => {
  if (!isRecord(data) || !Array.isArray(statCategories) || statCategories.length === 0)
    throw selectionInvalid();
  if (!Number.isInteger(data.player_id) || data.player_id !== expectedPlayerId) {
    throw selectionInvalid();
  }
  const experience = decodeSelectionExperience(data.experience, statCategories, expected);
  const focalGame = experience?.mode === 'historical' ? experience.focalGame : null;
  return {
    playerId: data.player_id,
    experience,
    h2h: decodeLogTable(data.h2h, statCategories, focalGame),
    archetype: decodeLogTable(data.archetype, statCategories, focalGame),
    seasonContext: selectionSeasonContext(data.season_context),
  };
};

export const fetchMatchupSelection = async (
  gameId,
  playerId,
  statCategories,
  { signal, mode, focalGameLine, season } = {},
) => {
  if (
    typeof gameId !== 'string' ||
    !gameId ||
    !Number.isInteger(playerId) ||
    !Array.isArray(statCategories) ||
    statCategories.length === 0
  )
    throw selectionInvalid();
  const response = await apiClient
    .get(getApiUrl('MATCHUP_SELECTION'), {
      params: { game_id: gameId, player_id: playerId, ...(season ? { season } : {}) },
      signal,
    })
    .catch((error) => {
      throw seasonRefusalOr(error);
    });
  return decodeMatchupSelection(response.data, statCategories, playerId, {
    gameId,
    mode,
    focalGameLine,
  });
};
