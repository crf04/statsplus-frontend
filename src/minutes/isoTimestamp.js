/*
 * Minutes Slate timestamps have exactly one form, the one build.py writes and
 * the backend accepts: `YYYY-MM-DDTHH:MM:SS±HH:MM`. Returns the instant in
 * milliseconds, or null for anything else.
 */
const TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})([+-])([01]\d|2[0-3]):([0-5]\d)$/;

export const parseIsoTimestamp = (value) => {
  if (typeof value !== 'string') return null;
  const match = TIMESTAMP.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (date.getUTCDate() !== day) return null;
  date.setUTCHours(hour, minute, second);
  const offset = (Number(match[8]) * 60 + Number(match[9])) * 60_000;
  return date.getTime() - (match[7] === '-' ? -offset : offset);
};
