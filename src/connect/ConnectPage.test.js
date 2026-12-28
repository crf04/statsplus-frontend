import fs from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { geminiConnector } from './gemini';

let mockSignedIn = false;

jest.mock('../contexts/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({
    currentUser: mockSignedIn ? { displayName: 'Test Viewer' } : null,
    loading: false,
    error: null,
    signInWithGoogle: jest.fn(),
    logout: jest.fn(),
    getToken: jest.fn(),
    isAuthenticated: mockSignedIn,
    isAdmin: false,
  }),
}));

const CONNECTOR_URL = 'https://mcp.courtai.app/mcp';

const installClipboard = (writeText) => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  });
};

const renderConnectRoute = async (hash = '') => {
  window.history.pushState({}, '', `/connect${hash}`);
  render(<App />);
  const heading = await screen.findByRole('heading', {
    level: 1,
    name: 'Ask CourtAI from your chat',
  });
  // Route entry focuses the heading; wait for it so later focus moves are ours.
  await waitFor(() => expect(heading).toHaveFocus());
};

const scrollIntoView = Element.prototype.scrollIntoView;
beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});
afterAll(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
});
afterEach(() => {
  mockSignedIn = false;
  delete navigator.clipboard;
  window.history.pushState({}, '', '/');
});

test('a signed-out visitor reaches the Connect page from the main nav', async () => {
  window.history.pushState({}, '', '/matchups');
  render(<App />);

  const nav = screen.getByRole('navigation', { name: 'Primary' });
  const link = within(nav).getByRole('link', { name: 'Connect' });
  expect(link).toHaveAttribute('href', '/connect');

  userEvent.click(link);

  expect(
    await screen.findByRole('heading', { level: 1, name: 'Ask CourtAI from your chat' }),
  ).toBeInTheDocument();
  expect(screen.getByText(CONNECTOR_URL)).toBeInTheDocument();
});

test('a signed-in viewer keeps the Connect link in the main nav', () => {
  mockSignedIn = true;
  window.history.pushState({}, '', '/matchups');
  render(<App />);

  const nav = screen.getByRole('navigation', { name: 'Primary' });
  expect(within(nav).getByRole('button', { name: /Test Viewer/ })).toBeInTheDocument();
  expect(within(nav).getByRole('link', { name: 'Connect' })).toHaveAttribute('href', '/connect');
});

test('copying puts exactly the connector URL on the clipboard and confirms it', async () => {
  let clipboardText = '';
  installClipboard((text) => {
    clipboardText = text;
    return Promise.resolve();
  });
  await renderConnectRoute();

  userEvent.click(screen.getByRole('button', { name: 'Copy connector URL' }));

  expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  expect(clipboardText).toBe('https://mcp.courtai.app/mcp');
});

test('a blocked clipboard leaves the URL on the page and the button ready to retry', async () => {
  let rejectWrite;
  installClipboard(
    () =>
      new Promise((resolve, reject) => {
        rejectWrite = reject;
      }),
  );
  await renderConnectRoute();

  userEvent.click(screen.getByRole('button', { name: 'Copy connector URL' }));
  await act(async () => {
    rejectWrite(new DOMException('Denied', 'NotAllowedError'));
  });

  expect(screen.getByRole('button', { name: 'Copy connector URL' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Copied' })).not.toBeInTheDocument();
  expect(screen.getByText(CONNECTOR_URL)).toBeVisible();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('Chat app steps sit behind tabs, Claude first, and arrow keys switch them', async () => {
  await renderConnectRoute();

  const setup = screen.getByRole('region', { name: 'Connect CourtAI' });
  const tabs = within(setup).getAllByRole('tab');
  expect(tabs.map((tab) => tab.textContent)).toEqual(['Claude', 'ChatGPT', 'Gemini', 'Agents']);

  let panel = within(setup).getByRole('tabpanel', { name: 'Claude' });
  expect(within(panel).getByRole('list').tagName).toBe('OL');
  expect(within(panel).getByText(/Team or Enterprise.*Owner/)).toBeInTheDocument();
  expect(within(panel).getByRole('listitem')).toHaveTextContent(/Add custom connector/);
  expect(within(panel).getByRole('link', { name: 'Add CourtAI to Claude' })).toHaveAttribute(
    'href',
    'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=CourtAI&connectorUrl=https%3A%2F%2Fmcp.courtai.app%2Fmcp',
  );
  expect(within(panel).getByRole('link', { name: 'organization install link' })).toHaveAttribute(
    'href',
    'https://claude.ai/admin-settings/connectors?modal=add-custom-connector&connectorName=CourtAI&connectorUrl=https%3A%2F%2Fmcp.courtai.app%2Fmcp',
  );

  tabs[0].focus();
  fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });

  expect(within(setup).getByRole('tab', { name: 'ChatGPT' })).toHaveFocus();
  expect(within(setup).getByRole('tab', { name: 'ChatGPT' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  panel = within(setup).getByRole('tabpanel', { name: 'ChatGPT' });
  expect(within(panel).getByText(/plan or workspace permissions/)).toBeVisible();
  expect(within(panel).getByText(/setup isn’t available in the phone app/)).toBeInTheDocument();
  expect(within(panel).getByRole('listitem')).toHaveTextContent(/Add custom MCP server/);
  expect(within(panel).queryByText(/OAuth/)).toBeNull();
  expect(within(setup).queryByText(/Add custom connector/)).toBeNull();

  fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
  expect(within(setup).getByRole('tab', { name: 'Gemini' })).toHaveFocus();
  expect(within(setup).getByRole('tabpanel', { name: 'Gemini' })).toBeVisible();
  fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
  expect(within(setup).getByRole('tab', { name: 'Agents' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement, { key: 'ArrowRight' });
  expect(within(setup).getByRole('tab', { name: 'Claude' })).toHaveFocus();
  expect(within(setup).getByRole('tabpanel', { name: 'Claude' })).toBeInTheDocument();

  fireEvent.keyDown(document.activeElement, { key: 'ArrowLeft' });
  expect(within(setup).getByRole('tab', { name: 'Agents' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement, { key: 'ArrowLeft' });
  expect(within(setup).getByRole('tab', { name: 'Gemini' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement, { key: 'ArrowLeft' });
  expect(within(setup).getByRole('tab', { name: 'ChatGPT' })).toHaveFocus();
  expect(within(setup).getByRole('tab', { name: 'ChatGPT' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  fireEvent.keyDown(document.activeElement, { key: 'ArrowLeft' });
  expect(within(setup).getByRole('tab', { name: 'Claude' })).toHaveFocus();

  // Every tab names a panel that exists; the inactive one is hidden, not removed.
  for (const tab of within(setup).getAllByRole('tab', { hidden: true })) {
    expect(document.getElementById(tab.getAttribute('aria-controls'))).not.toBeNull();
  }

  fireEvent.click(within(setup).getByRole('tab', { name: 'ChatGPT' }));
  expect(within(setup).getByRole('tabpanel', { name: 'ChatGPT' })).toBeInTheDocument();
});

test('the Agents tab copies instructions and shows the commands llms.txt gives', async () => {
  let copied;
  installClipboard(async (text) => {
    copied = text;
  });
  await renderConnectRoute('?app=agents#guide-setup');
  const panel = within(screen.getByRole('tabpanel', { name: 'Agents' }));

  fireEvent.click(panel.getByRole('button', { name: 'Copy instructions for your agent' }));
  expect(await panel.findByRole('button', { name: 'Copied' })).toBeVisible();
  expect(copied).toContain('URL: https://mcp.courtai.app/mcp');
  expect(copied).toContain("I don't need a CourtAI account first");

  const llms = fs.readFileSync(path.resolve(process.cwd(), 'public/llms.txt'), 'utf8');
  for (const [name, commands] of [
    [
      'Claude Code',
      [
        'claude mcp add --transport http --scope user courtai https://mcp.courtai.app/mcp',
        'claude mcp login courtai',
      ],
    ],
    ['Codex', ['codex mcp add courtai --url https://mcp.courtai.app/mcp']],
    [
      'Other agents (mcp.json)',
      ['{"mcpServers": {"courtai": {"type": "http", "url": "https://mcp.courtai.app/mcp"}}}'],
    ],
  ]) {
    const group = panel.getByRole('group', { name });
    for (const command of commands) {
      expect(group).toHaveTextContent(command);
      expect(llms).toContain(command);
    }
  }
});

test('the page shows the real card and a guide of six lessons, each linked from its contents', async () => {
  await renderConnectRoute();

  expect(
    screen.getByTitle('CourtAI Matchup card: Cade Cunningham against Charlotte'),
  ).toHaveAttribute('src', '/mcp-cards/matchup.html');

  const contents = within(screen.getByRole('navigation', { name: 'In this guide' }));
  const links = contents.getAllByRole('link');
  const headings = within(screen.getByRole('main')).getAllByRole('heading', { level: 2 });
  const lessons = [
    ['Connect CourtAI', '#guide-setup'],
    ['Ask one question', '#guide-ask'],
    ['Watch the tutorials', '#guide-tutorials'],
    ['Hand it an outcome', '#guide-outcome'],
    ['Let it run the research', '#guide-research'],
    ['Everything it can do', '#guide-tools'],
  ];
  expect(links).toHaveLength(lessons.length);
  expect(headings).toHaveLength(lessons.length);
  lessons.forEach(([title, href], index) => {
    expect(links[index]).toHaveAccessibleName(title);
    expect(links[index]).toHaveAttribute('href', href);
    expect(headings[index]).toHaveAccessibleName(title);
    // The contents link lands on the lesson it names.
    expect(document.getElementById(href.slice(1))).toBe(
      screen.getByRole('region', { name: title }),
    );
  });
});

test('a Copy button puts exactly its prompt on the clipboard', async () => {
  let clipboardText = '';
  installClipboard((text) => {
    clipboardText = text;
    return Promise.resolve();
  });
  await renderConnectRoute();

  const ask = within(screen.getByRole('region', { name: 'Ask one question' }));
  const habit = ask.getByText('Say the stat').closest('li');
  userEvent.click(within(habit).getByRole('button', { name: 'Copy' }));

  expect(await within(habit).findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  expect(clipboardText).toBe("Show Cade Cunningham's assists matchup against Charlotte.");
  expect(ask.getAllByRole('button', { name: 'Copy' })).toHaveLength(3);
});

test('Gemini starter examples copy the chart request and switch back with the app', async () => {
  let copied;
  installClipboard(async (text) => {
    copied = text;
  });
  await renderConnectRoute('?app=gemini#guide-ask');
  const ask = within(screen.getByRole('region', { name: 'Ask one question' }));
  const examples = ask.getAllByRole('listitem');
  expect(examples).toHaveLength(4);
  expect(ask.getByText(/Copy a question and open Gemini/)).toBeVisible();
  expect(ask.getByText(/Compare teams by the number of players listed as out/)).toBeVisible();
  expect(ask.queryByRole('link', { name: 'Ask Claude' })).toBeNull();
  for (const example of examples) {
    const row = within(example);
    expect(row.getByRole('link', { name: 'Open Gemini' })).toHaveAttribute(
      'href',
      'https://gemini.google.com/app',
    );
    const question = row.getByText(/interactive chart right here in chat/);
    fireEvent.click(row.getByRole('button', { name: 'Copy' }));
    expect(await row.findByRole('button', { name: 'Copied' })).toBeVisible();
    expect(copied).toBe(question.textContent);
  }
  fireEvent.click(screen.getByRole('tab', { name: 'ChatGPT' }));
  expect(ask.queryByText(/interactive chart right here in chat/)).toBeNull();
  expect(ask.getAllByRole('button', { name: 'Copy' })).toHaveLength(4);
  expect(ask.getByText("Show Cade Cunningham's assists matchup against Charlotte.")).toBeVisible();
});

test('All opens on the first two jobs, and Show all reveals all 28 capabilities', async () => {
  await renderConnectRoute();

  const tools = within(screen.getByRole('region', { name: 'Everything it can do' }));
  const cardTitles = () =>
    tools.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent);

  expect(tools.getByRole('button', { name: /^All/ })).toHaveAttribute('aria-pressed', 'true');
  expect(cardTitles()).toHaveLength(9);
  const position = within(
    tools.getByRole('heading', { name: 'Compare defenses by position' }).closest('li'),
  );
  expect(position.getByText(/16.08% above/)).toBeVisible();
  expect(cardTitles()[0]).toBe('Scan a whole night');

  fireEvent.click(tools.getByRole('button', { name: 'Show all 28 (19 more)' }));

  expect(cardTitles()).toHaveLength(28);
  expect(tools.queryByRole('button', { name: /^Show all/ })).not.toBeInTheDocument();

  fireEvent.click(tools.getByRole('button', { name: /^Check the history/ }));

  expect(tools.getByRole('button', { name: /^Check the history/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(cardTitles()).toHaveLength(6);
  expect(cardTitles()).toContain('A whole past season');
});

test('Build and keep ideas says what the connector changes in your account', async () => {
  await renderConnectRoute();

  const tools = within(screen.getByRole('region', { name: 'Everything it can do' }));
  fireEvent.click(tools.getByRole('button', { name: /^Build and keep ideas/ }));
  const card = (title) =>
    within(tools.getByRole('heading', { level: 4, name: title }).closest('li'));

  expect(card('Change a saved Target').getByText('Edit Target')).toBeVisible();
  expect(card('Change a saved Target').getByText('Changes your account')).toBeVisible();
  expect(card('Delete a Target').getByText('Delete Target')).toBeVisible();
  expect(card('Delete a Target').getByText('Changes your account')).toBeVisible();
  expect(card('Keep game-log filters').getByText(/it never edits or deletes\./)).toBeVisible();
  expect(tools.queryByText(/Saves to your account/)).not.toBeInTheDocument();
});

test('the recorded runs stay folded until opened', async () => {
  await renderConnectRoute();

  const outcome = within(screen.getByRole('region', { name: 'Hand it an outcome' }));
  // The anatomy shows before any fold.
  expect(outcome.getByText('What you want to know')).toBeVisible();
  const runs = outcome.getByText('Step through four runs');
  expect(outcome.getByRole('tab', { name: 'Scan the injury report' })).not.toBeVisible();

  fireEvent.click(runs);

  expect(outcome.getByRole('tab', { name: 'Scan the injury report' })).toBeVisible();

  const research = within(screen.getByRole('region', { name: 'Let it run the research' }));
  expect(research.getByRole('button', { name: 'Copy brief' })).not.toBeVisible();

  fireEvent.click(research.getByText('Step through the whole run'));

  expect(research.getByRole('button', { name: 'Copy brief' })).toBeVisible();
  expect(research.getByText(/over his 18\.5 line in 16 of 21\./)).toBeVisible();
});

test('arrow keys move between the outcome runs and show the chosen run', async () => {
  await renderConnectRoute();

  const outcome = within(screen.getByRole('region', { name: 'Hand it an outcome' }));
  fireEvent.click(outcome.getByText('Step through four runs'));
  const first = outcome.getByRole('tab', { name: 'Scan the injury report' });
  first.focus();

  fireEvent.keyDown(first, { key: 'ArrowRight' });

  const second = outcome.getByRole('tab', { name: 'Scout a game' });
  expect(second).toHaveAttribute('aria-selected', 'true');
  expect(second).toHaveFocus();
  expect(first).toHaveAttribute('tabindex', '-1');
  const panel = outcome.getByRole('tabpanel', { name: 'Scout a game' });
  expect(
    within(panel).getByText(
      /^Scout DET @ CHA on April 10, 2026\. Tell me where Detroit has an edge/,
    ),
  ).toBeVisible();

  fireEvent.keyDown(second, { key: 'ArrowLeft' });
  expect(first).toHaveAttribute('aria-selected', 'true');
  expect(first).toHaveAttribute('aria-controls', panel.id);

  fireEvent.keyDown(first, { key: 'ArrowLeft' });
  expect(outcome.getByRole('tab', { name: 'Find a type of player' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('Ask one question shows the clip poster and its tweet, and plays the video only when asked', async () => {
  await renderConnectRoute();

  const ask = screen.getByRole('region', { name: 'Ask one question' });
  const clip = within(ask).getByRole('complementary', { name: 'CourtAI in a chat' });
  expect(within(clip).getByRole('link', { name: /Watch on X/ })).toHaveAttribute(
    'href',
    'https://x.com/bighatprops/status/2110903548514852970',
  );
  expect(clip.querySelector('.clip-caption')).toHaveTextContent('CourtAI in a chat · 1:00');
  expect(document.querySelector('video')).toBeNull();

  await userEvent.click(within(clip).getByRole('button', { name: 'Play: CourtAI in a chat' }));

  const video = document.querySelector('dialog[open] video');
  expect(video).toHaveAttribute('src', '/clips/courtai-in-a-chat.mp4');
  expect(video).toHaveAttribute('poster', '/clips/courtai-in-a-chat.jpg');

  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(document.querySelector('video')).toBeNull();

  // Escape closes a native dialog without the Close button; the video goes with it.
  await userEvent.click(within(clip).getByRole('button', { name: 'Play: CourtAI in a chat' }));
  expect(document.querySelector('dialog[open] video')).not.toBeNull();
  fireEvent(document.querySelector('dialog[open]'), new Event('close'));
  expect(document.querySelector('video')).toBeNull();
});

test('Ask Claude opens a new Claude chat with exactly that prompt filled in', async () => {
  await renderConnectRoute();

  const ask = within(screen.getByRole('region', { name: 'Ask one question' }));
  const habit = ask.getByText('Say the stat').closest('li');
  const link = within(habit).getByRole('link', { name: 'Ask Claude' });

  expect(link).toHaveAttribute(
    'href',
    "https://claude.ai/new?q=Show%20Cade%20Cunningham's%20assists%20matchup%20against%20Charlotte.",
  );
  expect(link).toHaveAttribute('target', '_blank');
  expect(ask.getAllByRole('link', { name: 'Ask Claude' })).toHaveLength(4);
});

it('opens at the page for a malformed fragment instead of failing the route', async () => {
  await renderConnectRoute('#%E0%A4%A');
  expect(screen.queryByText('Could not load this page')).not.toBeInTheDocument();
});

test('ChatGPT opens Plugins, copies the server address and switches the guide in one click', async () => {
  let clipboard = '';
  installClipboard(async (text) => {
    clipboard = text;
  });
  await renderConnectRoute();
  const launch = screen.getByRole('link', { name: 'Connect to ChatGPT' });
  expect(launch).toHaveAttribute('href', 'https://chatgpt.com/plugins');
  expect(launch).toHaveAttribute('target', '_blank');
  expect(screen.getByRole('link', { name: 'Connect to Claude' })).toHaveAttribute(
    'href',
    'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=CourtAI&connectorUrl=https%3A%2F%2Fmcp.courtai.app%2Fmcp',
  );
  fireEvent.click(launch);
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeVisible();
  expect(clipboard).toBe(CONNECTOR_URL);
  expect(screen.getByRole('tabpanel', { name: 'ChatGPT' })).toBeVisible();
  expect(window.location.search).toBe('?app=chatgpt');
});

test('denied automatic copy explains how to continue and offers a working retry', async () => {
  installClipboard(async () => {
    throw new Error('blocked');
  });
  await renderConnectRoute();
  fireEvent.click(screen.getByRole('link', { name: 'Connect to ChatGPT' }));
  expect(await screen.findByText(/select and copy the URL/i)).toBeVisible();
  expect(screen.getByText(CONNECTOR_URL)).toBeVisible();
  installClipboard(async () => {});
  fireEvent.click(screen.getByRole('button', { name: 'Copy connector URL' }));
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeVisible();
  expect(screen.queryByText(/select and copy the URL/i)).toBeNull();
});

test('ChatGPT starts with one instruction, supports all steps, and resets when switching apps', async () => {
  await renderConnectRoute('?app=chatgpt');
  const panel = within(screen.getByRole('tabpanel', { name: 'ChatGPT' }));
  expect(panel.getAllByRole('listitem')).toHaveLength(1);
  expect(panel.getByRole('listitem')).toHaveTextContent(/Add custom MCP server/);
  expect(screen.queryByText(/OAuth/)).toBeNull();
  fireEvent.click(screen.getByText(/Try the experimental/));
  expect(screen.getByRole('link', { name: /Download CourtAI/ })).toHaveAttribute(
    'href',
    '/courtai-chatgpt.zip',
  );
  fireEvent.click(panel.getByRole('button', { name: 'Next step' }));
  expect(panel.getByText(/Name it CourtAI/)).toBeVisible();
  expect(panel.queryByText(/Add custom MCP server/)).toBeNull();
  fireEvent.click(panel.getByRole('button', { name: 'Show all steps' }));
  expect(panel.getAllByRole('listitem')).toHaveLength(4);
  fireEvent.click(panel.getByRole('button', { name: 'Guide me step by step' }));
  expect(panel.getByText(/Name it CourtAI/)).toBeVisible();
  fireEvent.click(panel.getByRole('button', { name: 'Show all steps' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Claude' }));
  expect(screen.getByRole('tabpanel', { name: 'Claude' })).toHaveTextContent('Step 1 of 4');
  expect(screen.getByRole('link', { name: 'Add CourtAI to Claude' })).toBeVisible();
  expect(screen.queryByText(/Try the experimental/)).toBeNull();
  expect(window.location.search).toBe('?app=claude');
  fireEvent.click(screen.getByRole('tab', { name: 'ChatGPT' }));
  expect(screen.getByRole('tabpanel', { name: 'ChatGPT' })).toHaveTextContent(
    /Add custom MCP server/,
  );
});

test('a recorded question reveals its evidence and switches without old answers', async () => {
  await renderConnectRoute();
  const demo = within(screen.getByRole('region', { name: 'Try CourtAI' }));
  fireEvent.click(demo.getByRole('button', { name: 'Without Cade' }));
  expect(demo.getByText(/Daniss Jenkins takes/)).toBeVisible();
  fireEvent.click(
    demo.getByRole('button', { name: 'How did Detroit use him against Golden State?' }),
  );
  expect(demo.getByText(/38\.4 minutes, including the entire third quarter/)).toBeVisible();
  fireEvent.click(demo.getByRole('button', { name: 'Miami at Washington' }));
  expect(demo.queryByText(/38\.4 minutes/)).not.toBeInTheDocument();
  expect(demo.getByText(/Bigs who live at the rim/)).toBeVisible();
});

test('a visitor can reach the first question without signing in and restart with another client', async () => {
  await renderConnectRoute('?app=chatgpt');
  for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
  expect(screen.queryByRole('button', { name: 'Copy connector URL' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Copy question' })).toBeVisible();
  installClipboard(async () => {
    throw new Error('blocked');
  });
  fireEvent.click(screen.getByRole('button', { name: 'Copy question' }));
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Copy manually: Use CourtAI to show Cade Cunningham’s assists matchup against Charlotte.',
  );
  expect(screen.getByRole('button', { name: 'Sign in to check activity' })).toBeVisible();
  fireEvent.click(screen.getByRole('link', { name: 'Connect to Claude' }));
  expect(await screen.findByRole('link', { name: 'Add CourtAI to Claude' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Copy question' })).toBeNull();
});

test('Gemini directs public visitors to production and keeps test connections on staging', () => {
  for (const host of ['www.courtai.app', 'courtai.app']) {
    expect(geminiConnector(host)).toBe('https://mcp.courtai.app/mcp');
  }
  for (const host of ['staging.courtai.app', 'localhost', '127.0.0.1', '[::1]']) {
    expect(geminiConnector(host)).toBe('https://mcp-staging.courtai.app/mcp');
  }
  for (const host of ['courtai.app.example', 'staging.courtai.app.example', 'preview.vercel.app']) {
    expect(geminiConnector(host)).toBeNull();
  }
});

test('Gemini recovers from denied copy and keeps its staging address and illustrations across steps', async () => {
  installClipboard(async () => {
    throw new Error('blocked');
  });
  await renderConnectRoute('?app=chatgpt&step=3#guide-setup');
  const link = screen.getByRole('link', { name: 'Connect to Gemini' });
  expect(link).toHaveAttribute('href', 'https://gemini.google.com/customize/connectors');
  expect(link).toHaveAttribute('target', '_blank');
  fireEvent.click(link);
  const panel = within(screen.getByRole('tabpanel', { name: 'Gemini' }));
  expect(await panel.findByText(/select and copy the URL/i)).toBeVisible();
  expect(window.location.search).toBe('?app=gemini');
  expect(panel.getByText('Gemini · Illustration')).toBeVisible();
  expect(panel.getByText(/personal US account/)).toBeVisible();
  expect(panel.queryByText(/experimental ChatGPT/)).toBeNull();
  expect(panel.getByText('https://mcp-staging.courtai.app/mcp')).toBeVisible();
  let copied;
  installClipboard(async (text) => {
    copied = text;
  });
  fireEvent.click(panel.getByRole('button', { name: 'Copy connector URL' }));
  expect(await panel.findByRole('button', { name: 'Copied' })).toBeVisible();
  expect(copied).toBe('https://mcp-staging.courtai.app/mcp');
  const next = () => fireEvent.click(panel.getByRole('button', { name: 'Next step' }));
  next();
  expect(panel.getByRole('listitem')).toHaveTextContent('MCP server URL');
  expect(panel.getByText('Next', { selector: '.setup-window strong' })).toBeVisible();
  next();
  expect(panel.queryByRole('group', { name: 'Connector URL' })).toBeNull();
  expect(panel.getByRole('listitem')).toHaveTextContent('Review what Gemini can share');
  next();
  expect(panel.getByRole('link', { name: 'Open Gemini ↗' })).toHaveAttribute(
    'href',
    'https://gemini.google.com/app',
  );
  const question =
    'Show Daniss Jenkins’s assists by game without Cade Cunningham in 2025-26. Draw an interactive bar chart right here in chat with a line for his full-season average. Use only CourtAI data and include the CourtAI chart link.';
  expect(panel.getByText(/If you only get a link/)).toBeVisible();
  expect(panel.getByText(question)).toBeVisible();
  fireEvent.click(panel.getByRole('button', { name: 'Copy question' }));
  expect(await panel.findByRole('button', { name: 'Copied' })).toBeVisible();
  expect(copied).toBe(question);
  fireEvent.click(screen.getByRole('tab', { name: 'ChatGPT' }));
  expect(screen.getByText(CONNECTOR_URL)).toBeVisible();
  expect(screen.queryByText('https://mcp-staging.courtai.app/mcp')).toBeNull();
});
