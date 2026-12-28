const trimTrailingSlashes = (value) => value.replace(/\/+$/, '');
const configuredApiBaseUrl = trimTrailingSlashes((process.env.REACT_APP_API_BASE_URL || '').trim());
const apiBaseUrl =
  process.env.NODE_ENV === 'production' ? '' : configuredApiBaseUrl || 'http://127.0.0.1:8000';

/*
 * The MCP server that previews and publishes Report Builder Cards
 * (crf04/statsplus#382, ADR 0006). A build may name it; otherwise staging's
 * site uses staging's server, any other production build production's, and
 * a local build expects one on port 8001 (the backend has 8000).
 */
const MCP_BASE_URLS = {
  production: 'https://mcp.courtai.app',
  staging: 'https://mcp-staging.courtai.app',
  local: 'http://127.0.0.1:8001',
};
const configuredMcpBaseUrl = trimTrailingSlashes((process.env.REACT_APP_MCP_BASE_URL || '').trim());
export const mcpBaseUrl = (hostname = window.location.hostname) => {
  if (configuredMcpBaseUrl) return configuredMcpBaseUrl;
  if (hostname === 'staging.courtai.app') return MCP_BASE_URLS.staging;
  return process.env.NODE_ENV === 'production' ? MCP_BASE_URLS.production : MCP_BASE_URLS.local;
};

const config = {
  // Production always stays same-origin so Vercel's /api rewrite owns backend routing.
  API_BASE_URL: apiBaseUrl,

  API_ENDPOINTS: {
    PLAYERS: '/api/players',
    TEAMS: '/api/teams',
    GAME_LOGS: '/api/games/game_logs',
    SLATE: '/api/games/slate',
    SLATE_EDGES: '/api/games/slate/edges',
    LADDER: '/api/games/ladder',
    SEASONS: '/api/games/seasons',
    MATCHUP: '/api/games/matchup',
    MATCHUP_SELECTION: '/api/games/matchup/selection',
    BET_LINKS: '/api/games/bet_links',
    MATCHUP_UNSCHEDULED: '/api/matchups/unscheduled',
    NEXT_OPPONENT: '/api/players/next-opponent',
    TEAM_STATS: '/api/teams/stats',
    POSITION_DEFENSE: '/api/teams/position-defense',
    NL_QUERY: '/api/nl-query',
    USER_ATTRIBUTION: '/api/user/attribution',
    MCP_STATUS: '/api/usage/mcp-status',
    CONNECT_VIEWED: '/api/usage/connect-viewed',
    USER_PROFILE: '/api/user/profile',
    SAVED_FILTER_SETS: '/api/user/saved-filter-sets',
    TEAM_SEASON_MINUTES: '/api/teams',
    DIET_BASELINES: '/api/diet/baselines',
    TARGETS: '/api/user/targets',
    TARGET_PREVIEW: '/api/user/targets/preview',
    TARGET_BACKTESTS: '/api/user/targets/backtests',
    FEEDBACK: '/api/user/feedback',
    REPORTS: '/api/reports',
    USER_REPORTS: '/api/user/reports',
    PUBLIC_HANDLE: '/api/user/public-handle',
    RESEARCH: '/api/research',
    RESEARCH_AUTHORS: '/api/research/authors',
    MINUTES_SLATES: '/api/minutes/slates',
    MINUTES_PREVIEW: '/api/minutes/preview',
  },

  APP_VERSION: process.env.REACT_APP_VERSION || '1.0.0',
  // The deployed commit (first seven characters), when the build knows it.
  APP_COMMIT: process.env.APP_COMMIT_SHA || '',
};

export const getApiUrl = (endpoint) => {
  return `${config.API_BASE_URL}${config.API_ENDPOINTS[endpoint] || endpoint}`;
};

export { default as apiClient } from './utils/axiosConfig';

export default config;
