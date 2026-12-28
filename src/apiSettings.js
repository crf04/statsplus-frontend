const DEFAULT_API_TIMEOUT = 5000;
const DEFAULT_NL_QUERY_TIMEOUT = 15000;

export const parseApiTimeout = (value, fallback = DEFAULT_API_TIMEOUT) => {
  const parsedValue = Number.parseInt(value, 10);
  return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : fallback;
};

export const API_TIMEOUT = parseApiTimeout(process.env.REACT_APP_API_TIMEOUT);
export const NL_QUERY_TIMEOUT = parseApiTimeout(
  process.env.REACT_APP_NL_QUERY_TIMEOUT,
  DEFAULT_NL_QUERY_TIMEOUT,
);
// A Target backtest or preview is a league-wide game-log scan, slower than the
// default request budget even on a warm backend.
export const TARGET_READ_TIMEOUT = 20000;
// The slate and its edges are slowest when nothing is cached, such as right
// after the morning data load: over 5 s, past the default budget.
export const SLATE_TIMEOUT = 15000;
// The backend cancels a web query at 30 s (statement_timeout); the request
// gives up just after, instead of hanging open.
export const GAME_LOGS_TIMEOUT = 35000;
// Publishing a Report is not idempotent, so the request waits well past a slow
// backend rather than inviting a retry that would publish it twice.
export const REPORT_PUBLISH_TIMEOUT = 30000;
