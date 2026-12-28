import { getTodaySlateDate } from './src/calendarDate';
import { applyLinkPreview, applyPageText, linkPreviewFor } from './src/linkPreview';
import { matchupPreviewFor } from './src/matchupPreview';
import { reportPreviewFor } from './src/reportPreview';
import { researchPreviewFor } from './src/researchPreview';

// Vercel serves the same static index.html for every route, and link
// unfurlers (iMessage, Slack, Discord, X) read only that HTML — they never run
// the app. So a shared Workspace, Slate or Matchup link is described here, at the edge, before
// the document reaches whoever is previewing it. Research pages too.
export const config = {
  matcher: [
    '/',
    '/matchups',
    '/matchups/:gameId',
    '/minutes',
    '/connect',
    '/targets',
    '/help',
    '/privacy',
    '/terms',
    '/skills/injury-brief',
    '/reports/:id',
    '/research',
    '/research/:author',
  ],
};

const PAGE_PREVIEWS = {
  '/skills/injury-brief': {
    title: 'Injury brief skill | CourtAI',
    description:
      "Have Claude read tonight's NBA injury report with CourtAI: who gains, checked against tonight's lines, in a short graded brief.",
  },
  '/connect': {
    title: 'NBA Stats MCP Server for Claude, ChatGPT and AI Agents | CourtAI',
    description:
      'Connect CourtAI, a hosted NBA stats MCP server: https://mcp.courtai.app/mcp. Player stats, game logs, matchups, prop lines, injuries and minutes. Sign in with Google; no API key.',
    // Real answers from finished seasons, so they stay true.
    notes: [
      'How often did Cade Cunningham top 9.5 assists at home in 2025-26? In 19 of 29 home games.',
      'How did Jamal Murray do with Nikola Jokić off the floor in 2025-26? 25.8 points and 8.5 assists per 36 minutes, over 946 minutes.',
      'What did Jalen Brunson average in 2024-25? 26.0 points, 7.3 assists and 2.9 rebounds in 65 games.',
      'Game logs start with the 2025-26 season. 2023-24 and 2024-25 have season averages only, and nothing earlier is covered.',
    ],
  },
  '/minutes': {
    title: 'NBA Minutes Projections Today | CourtAI',
    description:
      "Tonight's projected NBA minutes for every team, with last night's actual minutes beside the reads.",
  },
  '/targets': {
    title: 'NBA Defense Targets | CourtAI',
    description:
      'Save the NBA defenses you want to target, backtest the idea on past games and see which players fit.',
  },
  '/help': {
    title: 'Search Reference | CourtAI',
    description: 'What you can ask in the CourtAI search, with example NBA game log questions.',
  },
  '/privacy': {
    title: 'Privacy Policy | CourtAI',
    description: 'What CourtAI collects, how it is used and how to have it deleted.',
  },
  '/terms': {
    title: 'Terms of Service | CourtAI',
    description: 'The terms for using CourtAI, its website and its MCP server.',
  },
};

export const describeLink = async (request, now) => {
  const url = new URL(request.url);
  const today = getTodaySlateDate(now);
  const preview = url.pathname.startsWith('/reports/')
    ? await reportPreviewFor(url.pathname, url.origin)
    : url.pathname.startsWith('/research')
      ? await researchPreviewFor(url.pathname, url.origin)
      : (PAGE_PREVIEWS[url.pathname] ??
        (url.pathname.startsWith('/matchups')
          ? matchupPreviewFor(url.pathname, url.searchParams, { today })
          : linkPreviewFor(url.searchParams, { lineDate: today })));
  if (preview === null) return undefined;

  let response;
  let html;
  try {
    response = await fetch(new URL('/index.html', url.origin), {
      headers: { cookie: request.headers.get('cookie') ?? '' },
    });
    if (!response.ok) return undefined;
    html = applyLinkPreview(applyPageText(await response.text(), preview), {
      ...preview,
      image: preview.image && new URL(preview.image, url.origin).href,
    });
  } catch {
    // Vercel then serves the static document itself.
    return undefined;
  }
  const headers = new Headers(response.headers);
  // The body is the decoded text, so the fetched encoding and length no longer
  // describe it; a browser told `br` fails to decode it (staging serves `br`).
  headers.delete('content-encoding');
  headers.delete('content-length');
  headers.set('content-type', 'text/html; charset=utf-8');
  return new Response(html, { status: 200, headers });
};

export default function middleware(request) {
  return describeLink(request, new Date());
}
