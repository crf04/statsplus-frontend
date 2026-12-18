/*
 * Small formatting shared by the home page's ticker and Tonight row.
 */
// A value that rounds to zero reads "0%", never "−0%".
export const signedPercent = (value, digits = 0) => {
  const shown = Math.abs(value * 100).toFixed(digits);
  const sign = Number(shown) === 0 ? '' : value > 0 ? '+' : '−';
  return `${sign}${shown}%`;
};

const SUFFIXES = new Set(['Jr.', 'Sr.', 'II', 'III', 'IV']);

/* "Wendell Carter Jr." reads "Carter Jr." in a ticker cell; the suffix keeps
   "Jones Jr." apart from a teammate "Jones". */
export const lastName = (name) => {
  const parts = name.split(' ');
  let surname = parts.length - 1;
  while (surname > 0 && SUFFIXES.has(parts[surname])) surname -= 1;
  return parts.slice(surname).join(' ');
};

const ordinal = (n) => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
};

/* Rank 30 allows the most of a slice and rank 1 the fewest. */
export const rankPhrase = (rank) =>
  rank >= 16 ? `allow the ${ordinal(31 - rank)} most` : `allow the ${ordinal(rank)} fewest`;

/* The ticker's day label: "Fri, Apr 10". */
export const shortSlateDay = (date) =>
  new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));

/*
 * How the home page names the day it shows. Today is "Tonight" and opens the
 * plain Slate; a fallback day is named and opens its own date
 * (crf04/statsplus#242).
 */
const DAY_NAMES = { previous_game_day: 'Last game day', next_game_day: 'Next game day' };
export const dayName = (fallback) => DAY_NAMES[fallback] ?? null;
export const matchupsPath = (fallback, slateDate) =>
  fallback ? `/matchups?date=${slateDate}` : '/matchups';
