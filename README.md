# CourtAI

A React frontend for exploring NBA game-level data through structured filters, natural language queries, and chart-based visualizations. Built to make per-game player and team statistics easier to slice without writing SQL.

**Live app:** [courtai.app](https://courtai.app) _(the home page, Research and a Minutes preview are public; sign in for the workspace, Matchups, the full Minutes page and Targets)_

## Overview

CourtAI sits in front of an NBA game-log API and gives the same data three ways:

1. **Structured filtering** for users who know exactly what slice they want (player, team, matchup, season, date range, stat thresholds).
2. **Natural language queries** for plain-English questions like _"Giannis at home since November without Khris Middleton shooting 15+ times"_. The frontend forwards the prompt to a backend endpoint that resolves it into a structured filter set and returns matching game logs.
3. **Player and team profiles**: the Player Profile reads the player's Matchup against the opponent chosen in the Opposing Team card, beside that team's defensive profile.

The natural-language path is the one I cared most about — the structured filters are the fallback when the prompt is ambiguous.

## Routes and navigation

The shared navigation exposes the game-log search at `/` and the date-based NBA slate at
`/matchups?date=YYYY-MM-DD`. Omitting `date` asks the backend's date-less Slate read, which names the
day it chose (crf04/statsplus#242); the Today button opens the current Eastern-time slate. Unknown
client-side paths return to `/`, and Vercel's SPA fallback keeps direct links working. Signed-out
visitors keep the shared shell and see a sign-in prompt on the matchups route rather than being
redirected.

| Path                               | Page                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| `/`                                | Log Workspace and the public home page (Slate, edges and answered ladder are readable signed out) |
| `/help`                            | Linkable query reference                                                                          |
| `/connect`                         | Connect CourtAI to Claude and other MCP clients                                                   |
| `/matchups`, `/matchups/:gameId`   | Slate for a date; one game's Matchup sheet                                                        |
| `/minutes`                         | Minutes: each game's projected lineups and minutes; signed out, a one-game preview                |
| `/targets`, `/targets/:targetId`   | Saved Targets and a Target's detail, Lab and Backtest                                             |
| `/skills/injury-brief`             | The injury-brief skill page                                                                       |
| `/reports/new`                     | The Report Builder: an active account writes a report, inserts CourtAI Cards, and publishes it    |
| `/reports/:id`                     | A published report, also open to waitlisted visitors                                              |
| `/research`, `/research/@handle`   | Listed reports, Featured first, and one author's listed reports; public                           |
| `/privacy`, `/terms`               | Legal pages, also open to signed-out and waitlisted visitors                                      |
| `/operations`, `/admin/operations` | Admin operations console (the second path is an alias)                                            |

A waitlisted account sees only the public home page, a shared Log Workspace link (read-only), the legal pages,
published reports and Research, under a banner; `/reports/new` shows the banner instead of the editor, and every
other path returns home.

## Architecture

```
Browser  ──►  CourtAI (Vercel static)  ──►  /api/*  ──►  Backend (separate repo)
                    │
                    ├─► Firebase Auth (ID token attached to every API request)
                    │
                    └─► MCP server (/web/cards/preview, /web/reports: Report Builder Cards)
```

A few decisions worth calling out:

- **Same-origin API in production.** Vercel rewrites `/api/*` to the backend origin, so the frontend never deals with CORS. Production builds deliberately ignore `REACT_APP_API_BASE_URL`; in development it selects a direct backend origin.
- **Auth on the frontend, authorization on the backend.** Firebase issues an ID token; an Axios interceptor (`src/utils/axiosConfig.js`) attaches it to every API request. The backend verifies the token before returning data.
- **One charting library.** Chart.js (via react-chartjs-2, with the annotation plugin) draws every chart.
- **Natural language is a backend concern.** The frontend renders the prompt, posts to `/api/nl-query`, and displays the resolved filters + results. Anything LLM- or parser-related lives outside this repo.

## Features

- Multi-dimensional filtering (player, team, matchup, season, date, stat thresholds, teammates on/off court, home/away)
- Natural language query box, with a guided ladder on the landing page and a linkable query reference at `/help`
- The Log Workspace's Filtered vs Season card states its sample against the season: "12 of 71 games", or "0 of 71 games" when the filters leave nothing. Without a valid `season_game_count` from `/api/games/game_logs` (an older backend or a cached response) it reads "12 games". It shows no count while a request is loading or when the season has no games.
- Player Profile: the player's Matchup against the opponent chosen in the Opposing Team card, with Matchup Scores per market and a market picker tied to the Line Type
- Matchups: the day's Slate with the chosen game's preview and each defense's biggest soft spot by position, and a game page listing each player's line from one source with its Over and Under; a player's card (Player and defense tabs) opens every source's odds under the line, shows his last games as bars against it, the defense by position (Guards, Wings, Bigs) beside his games against that opponent and the Player Profile's Matchup Score card, and a stale sportsbook quote shows its age and is never the best price
- Minutes: each game's lineup cards with the biggest minutes changes, the ruled-out players per team, and actual minutes once a date finishes; signed out, one game tonight, a sign-up prompt and the last finished date
- An Advanced view in the Game Logs: 20 PBPStats play-by-play metrics and 9 NBA.com tracking values (touches, passes, contested shots, rim defense, distance run) in four groups, charted and filterable, with a strip under the chart for the Line Type
- Targets: saved, backtested conditions that resolve against the day's games
- Saved Filter Sets in the filter panel's Saved tab; the Game Logs default to the posted line when one exists, and list every provider and book posting it to pick from
- Reports and Research: published CourtAI reports, a public Research feed with author pages, and a Report Builder that inserts CourtAI Cards
- A System, Light or Dark Appearance menu in the header
- Connect page for the MCP connector (Claude, ChatGPT, Gemini and Agents tabs; this month's calls once connected), a setup prompt for accounts that never connected, an in-app feedback widget, and a public home page with legal pages
- Responsive layout via Tailwind + Bootstrap + custom CSS

## Tech Stack

- **Framework:** React 18 and Vite
- **HTTP:** Axios with a Firebase-auth interceptor
- **Auth:** Firebase Web SDK
- **Charts:** Chart.js, react-chartjs-2 and chartjs-plugin-annotation
- **Styling:** Tailwind CSS, Bootstrap, react-bootstrap, component-scoped CSS
- **Testing:** Jest + React Testing Library + Playwright, plus the e2e flow runner (`npm run test:flows`)

## Local Development

Requires Node `^22.22.3 || >=24.8.0` (see `engines` in `package.json` and `.nvmrc`).

```bash
python3 scripts/bootstrap.py
cp .env.example .env.local   # fill in values
npm start
```

The dev server runs at `http://localhost:5173` (the Vite default). API requests default to `http://127.0.0.1:8000` unless `REACT_APP_API_BASE_URL` is set, and the Report Builder previews Cards from an MCP server at `http://127.0.0.1:8001` unless `REACT_APP_MCP_BASE_URL` is set.

Common scripts:

```bash
npm start          # dev server
npm test           # Jest, single run (npm run test:watch to watch)
npm run build      # production build into build/
npm run test:e2e   # hermetic browser tests with mocked API contracts
```

See [`docs/testing.md`](docs/testing.md) for the feature-testing workflow, deployed smoke tests, and
Codex exploratory QA process.

### Environment Variables

The Vite configuration preserves the existing `REACT_APP_*` variables and also accepts equivalent `VITE_*` names. See `.env.example` for the full list. The Firebase web config values are public client config by design — the security boundary is Firebase auth rules and the backend's token verification, not these keys.

Error reporting is off unless `REACT_APP_SENTRY_DSN` (or `VITE_SENTRY_DSN`) is set; with it unset nothing is initialized or sent. API responses with a 5xx status are reported with their full `X-Request-ID` as the `request_id` tag, the same ID whose first eight characters appear as `(ref …)`. Page loads and web vitals are traced at `REACT_APP_SENTRY_TRACES_SAMPLE_RATE` (alias `VITE_SENTRY_TRACES_SAMPLE_RATE`, default `0.05`; a value outside 0 to 1 falls back to the default). Trace headers are not sent on API calls. Session replay stays off. Source maps upload to Sentry only when `SENTRY_AUTH_TOKEN` (with `SENTRY_ORG` and `SENTRY_PROJECT`) is present at build time.

## Backend API

This repo is the frontend only. It expects a backend serving the following; the list is representative, not exhaustive:

- `GET  /api/players`
- `GET  /api/teams`
- `GET  /api/games/game_logs`
- `GET  /api/games/slate?date=YYYY-MM-DD`
- `GET  /api/matchups/unscheduled` (the Player Profile's matchup card)
- `GET  /api/teams/stats`
- `POST /api/nl-query`
- `GET  /api/games/slate/edges`, `/api/games/ladder`, `/api/games/matchup`, `/api/games/seasons`
- `GET  /api/players/next-opponent`
- `GET  /api/teams/position-defense`
- `GET  /api/games/bet_links`
- `GET  /api/minutes/slates`, `/api/minutes/slates/:date`, `/api/minutes/preview` (public)
- `/api/user/targets` (plus `preview` and `backtests`), `/api/user/saved-filter-sets`
- `POST /api/user/feedback`, `POST /api/user/attribution`
- `GET  /api/usage/mcp-status`, `POST /api/usage/connect-viewed`
- `/api/reports`, `/api/user/reports`, `/api/user/public-handle`, `/api/research` (plus `/authors`)
- `/api/admin/collection/*` for the operations console

In production the deployed host (Vercel) rewrites `/api/*` to the backend origin and ignores `REACT_APP_API_BASE_URL`. In development, set `REACT_APP_API_BASE_URL` to point at a local or remote backend.

## Deployment

The frontend is on Vercel. A merge to `master` deploys to the staging site (staging.courtai.app), whose
`vercel.ts` rewrites `/api/*` to the staging backend through `STATSPLUS_API_ORIGIN`. Production goes live
only when that deployment is promoted in Vercel: by an agent once its live checks pass, or by the owner
for a high-risk range (see the coordination repository's AGENTS.md). Configuration:

- Build command: `npm run build`
- Output directory: `build`
- `/api/*` rewrites to the backend origin
- SPA fallback to `index.html` for client-side routes

## Project Status

CourtAI is a solo project, deployed and maintained as a portfolio piece. The backend lives in a separate (private) repository.

**Dependency maintenance.** The frontend uses Vite rather than Create React App, and unused runtime packages have been removed. Run `npm audit` as part of dependency maintenance; remaining advisories should be evaluated against the dependency path and browser bundle rather than ignored solely by severity count.

## License

[MIT](LICENSE)
