// A Defense Sheet reading with no league comparison says so rather than
// printing a relative figure it does not have. The Matchup sheet and a
// Target's readings show the same rows, so they refuse in the same words.
export const UNAVAILABLE_RELATIVE_LABEL = 'vs league: unavailable (not comparable)';

export const DIET_SHARE_DISPLAY_THRESHOLDS = Object.freeze({
  playTypes: Object.freeze({ minimumSigmaDeviation: 0.5, minimumVolumePerGame: 1 }),
  shotZones: Object.freeze({ minimumSigmaDeviation: 0.5, minimumVolumePerGame: 1 }),
  shotTypes: Object.freeze({ minimumSigmaDeviation: 0.5, minimumVolumePerGame: 4 }),
  assistLocations: Object.freeze({ minimumSigmaDeviation: 0.5, minimumVolumePerGame: 1 }),
  reboundTypes: Object.freeze({ minimumSigmaDeviation: 0.5, minimumVolumePerGame: 1 }),
});

// The volume floor reads the player's whole Base, as the backend's thin rule
// does, so a lean shows however few attempts the one slice (or its twos or
// threes) holds once his Base clears the floor.
//
// A base in THIN_FLAGGED_BASES shows a lean under the floor, marked thin, instead
// of withholding it: the reader sees the diet and is told the sample is small.
const THIN_FLAGGED_BASES = new Set(['reboundTypes']);

export const isThinDietShare = (base, baseVolumePerGame) =>
  THIN_FLAGGED_BASES.has(base) &&
  baseVolumePerGame < DIET_SHARE_DISPLAY_THRESHOLDS[base].minimumVolumePerGame;

export const shouldDisplayDietShare = (base, value, baseVolumePerGame) => {
  const threshold = DIET_SHARE_DISPLAY_THRESHOLDS[base];
  return (
    Boolean(threshold) &&
    value.sigmaDeviation !== null &&
    Math.abs(value.sigmaDeviation) >= threshold.minimumSigmaDeviation &&
    (THIN_FLAGGED_BASES.has(base) || baseVolumePerGame >= threshold.minimumVolumePerGame)
  );
};

export const dietBaseVolumePerGame = (player, base) =>
  player.dietShares[base].reduce((total, entry) => total + entry.season.volumePerGame, 0);

// Books are named in full where a sentence names them and by a two-letter mark
// where a row only needs to say which posted him.
const BOOK_NAMES = {
  prizepicks: 'PrizePicks',
  underdog: 'Underdog',
  draftkings: 'DraftKings',
  fanduel: 'FanDuel',
  dabble: 'Dabble',
  kalshi: 'Kalshi',
  novig: 'Novig',
  polymarket: 'Polymarket',
  betmgm: 'BetMGM',
  williamhill_us: 'Caesars',
  betrivers: 'BetRivers',
  fanatics: 'Fanatics',
  prophetx: 'ProphetX',
  pinnacle: 'Pinnacle',
  hardrockbet: 'Hard Rock',
};
const BOOK_MARKS = {
  prizepicks: 'PP',
  underdog: 'UD',
  draftkings: 'DK',
  fanduel: 'FD',
  dabble: 'DB',
  kalshi: 'KX',
  novig: 'NV',
  polymarket: 'PM',
  betmgm: 'MG',
  williamhill_us: 'CZ',
  betrivers: 'BR',
  fanatics: 'FN',
  prophetx: 'PX',
  pinnacle: 'PN',
  hardrockbet: 'HR',
};
// Prediction markets price the line from what traders pay, so a row leads with
// one when it can. Listed in the order they win a tie.
export const MARKET_PROVIDERS = Object.freeze(['polymarket', 'novig', 'kalshi']);
export const bookName = (provider) =>
  BOOK_NAMES[provider] || provider.charAt(0).toUpperCase() + provider.slice(1);
export const bookMark = (provider) => BOOK_MARKS[provider] || provider.slice(0, 2).toUpperCase();

// A Matchup Score reads as a signed whole percent wherever it is shown.
export const formatScorePercent = (value) => `${value >= 0 ? '+' : ''}${Math.round(value * 100)}%`;

/*
 * Defense Sheet slices in plain English. The wire names a slice by its
 * provider key (`Arc3Assists`, `OffRebound`); a reader should not have to
 * know it. Every slice the decoder accepts is named here.
 */
const SLICE_NAMES = {
  Transition: 'Transition',
  Isolation: 'Isolation',
  PRBallHandler: 'P&R ball handler',
  PRRollMan: 'P&R roll man',
  OffRebound: 'Putbacks',
  Spotup: 'Spot up',
  Cut: 'Cut',
  Handoff: 'Handoff',
  OffScreen: 'Off screen',
  Postup: 'Post up',
  'Restricted Area': 'Restricted area',
  'In The Paint (Non-RA)': 'Paint (non-restricted)',
  'Mid-Range': 'Mid-range',
  'Corner 3': 'Corner 3s',
  'Above the Break 3': 'Above-the-break 3s',
  'Catch and Shoot': 'Catch-and-shoot',
  Pullups: 'Pull-up',
  'Less Than 10 ft': 'Under 10 ft',
  Arc3Assists: 'Above-the-break 3s',
  Corner3Assists: 'Corner 3s',
  AtRimAssists: 'At the rim',
  ShortMidRangeAssists: 'Short mid-range',
  LongMidRangeAssists: 'Long mid-range',
  DefTwoPtRebounds: 'DREB off 2PT misses',
  DefThreePtRebounds: 'DREB off 3PT misses',
  FTDefRebounds: 'DREB off FT misses',
  OffTwoPtRebounds: 'OREB off 2PT misses',
  OffThreePtRebounds: 'OREB off 3PT misses',
  FTOffRebounds: 'OREB off FT misses',
  OPP_REB: 'Rebounds',
  OPP_TOV: 'Turnovers forced',
  OPP_STL: 'Steals',
  OPP_BLK: 'Blocks',
  OPP_PTS: 'Points',
  OPP_AST: 'Assists',
  OPP_FGM: 'FG made',
  OPP_FGA: 'FG attempts',
  OPP_FG3M: '3s made',
  OPP_FG3A: '3PT attempts',
  OPP_FTM: 'FT made',
  OPP_FTA: 'FT attempts',
};
export const sliceName = (sliceKey) => SLICE_NAMES[sliceKey] || sliceKey;

// One player's season diet fact for one slice, whether or not it is displayable.
// Capture reads it for the league average the slice is measured against, which
// the display gate has no say over. A shot value ('2' or '3') reads just the
// shot type's twos or threes, or nothing when the split is missing.
export const findDietShare = (player, base, sliceKey, shotValue = null) => {
  const season = player.dietShares[base]?.find((entry) => entry.key === sliceKey)?.season;
  if (!season) return null;
  return shotValue ? season.shotValues?.[shotValue] || null : season;
};

export const getDisplayableDietShare = (player, base, sliceKey, shotValue = null) => {
  const value = findDietShare(player, base, sliceKey, shotValue);
  if (!value) return null;
  return shouldDisplayDietShare(base, value, dietBaseVolumePerGame(player, base)) ? value : null;
};

// Stat Categories read in box-score order wherever a reader picks one: the
// Defense Sheet market tabs and the selection card. The API lists them
// alphabetically. Anything unnamed here keeps its API position at the end.
export const CATEGORY_ORDER = Object.freeze([
  'PTS',
  'REB',
  'AST',
  '3PM',
  'STL',
  'BLK',
  'TOV',
  'FGA',
  'FGM',
  'FG2A',
  'FG2M',
  'FG3A',
  'FTA',
  'FTM',
  'PR',
  'PA',
  'RA',
  'PRA',
  'STKS',
]);

// Codes a reader may not know on sight; the rest read as they are.
const CATEGORY_LABELS = Object.freeze({
  FTA: 'Free Throws Attempted',
  FTM: 'Free Throws Made',
  FGM: 'Field Goals Made',
  FG2M: 'Two-Pointers Made',
});

export const categoryLabel = (category) => CATEGORY_LABELS[category] ?? category;

export const orderCategories = (categories) => {
  const rank = (category) => {
    const index = CATEGORY_ORDER.indexOf(category);
    return index === -1 ? CATEGORY_ORDER.length : index;
  };
  return [...categories].sort((a, b) => rank(a) - rank(b));
};
