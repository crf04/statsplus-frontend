/*
 * The backend accepts a Minutes Slate timestamp when Python 3.11's
 * `datetime.fromisoformat` parses it with an offset, which takes more ISO 8601
 * forms than `Date.parse` does: basic `20261210T113500-0500`, week dates
 * `2026-W50-4`, any separator character, a comma before fractions, and offsets
 * written `-05`, `-0500` or with seconds. This reads those forms and returns
 * the instant in milliseconds, or null for anything else, including a
 * timestamp without an offset.
 */
const FRACTION = '(?:[.,](\\d+))?';
const clock = (sep) => `(\\d{2})(?:${sep}(\\d{2})(?:${sep}(\\d{2})${FRACTION})?)?`;
const DAY =
  '(\\d{4})-(\\d{2})-(\\d{2})|(\\d{4})(\\d{2})(\\d{2})|(\\d{4})-W(\\d{2})(?:-(\\d))?|(\\d{4})W(\\d{2})(\\d)?';
const TIME = `${clock(':')}|${clock('')}`;
const OFFSET = `Z|([+-])(?:${clock(':')}|${clock('')})`;
const TIMESTAMP = new RegExp(`^(?:${DAY})[\\s\\S](?:${TIME})(?:${OFFSET})$`);

const DAY_MS = 86_400_000;
const num = (digits) => (digits === undefined ? 0 : Number(digits));
// Python keeps microseconds and drops further digits.
const fractionMs = (digits) =>
  digits === undefined ? 0 : Number(`0.${digits.slice(0, 6)}`) * 1000;
// The groups of whichever alternative matched.
const first = (groups, count) => {
  for (let at = 0; at < groups.length; at += count) {
    if (groups[at] !== undefined) return groups.slice(at, at + count);
  }
  return [];
};

const utcDay = (year, month, day) => {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getTime();
};

const calendarDay = (year, month, day) => {
  if (month < 1 || month > 12 || day < 1) return null;
  const ms = utcDay(year, month, day);
  return new Date(ms).getUTCDate() === day ? ms : null;
};

// Week 53 exists only when the year starts on a Thursday, or a Wednesday in a leap year.
const weekDay = (year, week, weekday) => {
  const jan1 = (new Date(utcDay(year, 1, 1)).getUTCDay() + 6) % 7; // Monday 0
  const leap = new Date(utcDay(year, 2, 29)).getUTCDate() === 29;
  const lastWeek = jan1 === 3 || (jan1 === 2 && leap) ? 53 : 52;
  if (week < 1 || week > lastWeek || weekday < 1 || weekday > 7) return null;
  const firstMonday = utcDay(year, 1, 1) + ((jan1 <= 3 ? 0 : 7) - jan1) * DAY_MS;
  return firstMonday + ((week - 1) * 7 + weekday - 1) * DAY_MS;
};

export const parseIsoTimestamp = (value) => {
  if (typeof value !== 'string') return null;
  const match = TIMESTAMP.exec(value);
  if (!match) return null;
  const groups = match.slice(1);

  let day;
  if (groups[0] !== undefined || groups[3] !== undefined) {
    const [year, month, date] = first(groups.slice(0, 6), 3).map(Number);
    day = year >= 1 ? calendarDay(year, month, date) : null;
  } else {
    const [year, week, weekday] = first(groups.slice(6, 12), 3);
    day = Number(year) >= 1 ? weekDay(Number(year), Number(week), num(weekday ?? '1')) : null;
  }
  if (day === null) return null;

  const [hour, minute, second, fraction] = first(groups.slice(12, 20), 4);
  if (num(hour) > 23 || num(minute) > 59 || num(second) > 59) return null;
  const time = ((num(hour) * 60 + num(minute)) * 60 + num(second)) * 1000 + fractionMs(fraction);

  let offset = 0;
  if (groups[20] !== undefined) {
    const [oh, om, os, ofraction] = first(groups.slice(21, 29), 4);
    offset = ((num(oh) * 60 + num(om)) * 60 + num(os)) * 1000 + fractionMs(ofraction);
    if (offset >= DAY_MS) return null;
    if (groups[20] === '-') offset = -offset;
  }
  return day + time - offset;
};
