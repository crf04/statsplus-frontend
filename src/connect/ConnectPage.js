import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CONNECTOR_URL, geminiConnector } from './gemini';
import ConnectGuide, { Lesson } from './ConnectGuide';
import ResearchDemo from './ResearchDemo';
import AgentSetup from './AgentSetup';
import SetupSteps from './SetupSteps';
import CopyPrompt from './CopyPrompt';
import SetupTabs from './SetupTabs';
import useConnectVisit from './useConnectVisit';
import useMonthCalls from './useMonthCalls';
import './ConnectPage.css';

// Claude's install links open its Add custom connector dialog with the name and URL filled in;
// the admin path opens the organization-wide dialog for a Team or Enterprise Owner.
const claudeInstallLink = (path) =>
  `https://claude.ai/${path}?modal=add-custom-connector&connectorName=CourtAI` +
  `&connectorUrl=${encodeURIComponent(CONNECTOR_URL)}`;
const CLAUDE_INSTALL_URL = claudeInstallLink('customize/connectors');
const CLAUDE_ORG_INSTALL_URL = claudeInstallLink('admin-settings/connectors');

const COPIED_MS = 2000;

const CLIENTS = [
  {
    id: 'claude',
    name: 'Claude',
    setupUrl: CLAUDE_INSTALL_URL,
    connector: CONNECTOR_URL,
    hint: 'Opens a prefilled form',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    setupUrl: 'https://chatgpt.com/plugins',
    connector: CONNECTOR_URL,
    hint: 'Copies the URL and opens Plugins',
  },
];
const geminiUrl = geminiConnector();
if (geminiUrl) {
  CLIENTS.push({
    id: 'gemini',
    name: 'Gemini',
    setupUrl: 'https://gemini.google.com/customize/connectors',
    connector: geminiUrl,
    hint: 'Copies the URL and opens Connectors',
  });
}

const AGENTS = { id: 'agents', name: 'Agents' };
const TABS = [...CLIENTS, AGENTS];

function Handoff({ client }) {
  const url = window.location.origin + '/connect?app=' + client.id + '#guide-setup';
  return (
    <div className="demo-handoff">
      <strong>Continue on your computer</strong>
      <span>
        Send yourself the {client.name} setup guide. New to CourtAI? Signing in with Google creates
        your account.
      </span>
      <div className="demo-actions">
        <CopyPrompt text={url} label="Copy setup link" />
        <a href={'mailto:?subject=Set%20up%20CourtAI&body=' + encodeURIComponent(url)}>
          Email setup link
        </a>
      </div>
    </div>
  );
}

// A link from another page to a lesson (/connect#guide-tutorials) arrives before this
// lazy page renders, so the browser never scrolls to it. Scroll once rendered, and
// again while the card above settles its height, until the visitor scrolls.
const SETTLE_MS = 5000;
const STOP_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown', 'click'];

const lessonFor = (hash) => {
  let id = hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // A malformed fragment is matched as typed rather than crashing the page.
  }
  return id && document.getElementById(id);
};

const useScrollToHash = () => {
  const { hash, key } = useLocation();
  useEffect(() => {
    const target = lessonFor(hash);
    if (!target) return undefined;
    const scroll = () => target.scrollIntoView({ block: 'start' });
    scroll();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(scroll);
    observer.observe(document.body);
    const stop = () => observer.disconnect();
    const timer = setTimeout(stop, SETTLE_MS);
    STOP_EVENTS.forEach((type) => window.addEventListener(type, stop, { passive: true }));
    return () => {
      stop();
      clearTimeout(timer);
      STOP_EVENTS.forEach((type) => window.removeEventListener(type, stop));
    };
  }, [hash, key]);
};

const ConnectPage = () => {
  useConnectVisit();
  const [monthCalls, updateMonthCalls] = useMonthCalls();
  const { search } = useLocation();
  const requested = new URLSearchParams(search).get('app');
  const client = CLIENTS.find(({ id }) => id === requested) ?? CLIENTS[0];
  const agents = requested === AGENTS.id;
  const app = agents ? AGENTS.id : client.id;
  const headingRef = useRef(null);
  const navigate = useNavigate();
  const [copyState, setCopyState] = useState('');
  const [launch, setLaunch] = useState(0);

  // A client-side route change moves no focus on its own.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  useScrollToHash();

  useEffect(() => {
    if (copyState !== 'copied') return undefined;
    const timer = setTimeout(() => setCopyState(''), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copyState]);

  const copyUrl = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
    } catch {
      setCopyState('blocked');
    }
  };

  function select(client) {
    setCopyState('');
    navigate('?app=' + client + '#guide-setup', { replace: true });
  }

  // Keep the link's native new-tab action. The clipboard write must begin in
  // the click, while this tab still has focus and a browser activation.
  function start(choice) {
    select(choice.id);
    if (choice.id !== 'claude') copyUrl(choice.connector);
    setLaunch((n) => n + 1);
  }

  return (
    <main className="connect-page">
      <div className="connect-hero">
        <div className="connect-pitch">
          <p className="connect-eyebrow">CourtAI Connect</p>
          <h1 className="connect-title" tabIndex={-1} ref={headingRef}>
            Ask CourtAI from your chat
          </h1>
          <p className="connect-lede">
            Ask about NBA matchups and game logs, then explore the numbers in interactive charts.
          </p>
          {/* The count takes the link's place, so its arrival moves nothing below. */}
          {monthCalls ? (
            <span className="connect-month-calls">{monthCalls}</span>
          ) : (
            <a className="try-link" href="#try">
              Try before connecting ↓
            </a>
          )}
        </div>
        <div className="demo-start">
          {CLIENTS.map((choice) => (
            <a
              key={choice.id}
              href={choice.setupUrl}
              aria-label={`Connect to ${choice.name}`}
              target="_blank"
              rel="noreferrer"
              onClick={() => start(choice)}
            >
              <strong>Connect to {choice.name} ↗</strong>
              <span>{choice.hint}</span>
            </a>
          ))}
        </div>
      </div>
      <Lesson id="guide-setup">
        <div id="connect-setup">
          <SetupTabs
            clients={TABS}
            label="Chat app"
            idPrefix="connect"
            selectedId={app}
            onSelect={select}
          >
            {agents ? (
              <AgentSetup />
            ) : (
              <SetupSteps
                key={app + launch}
                handoff={<Handoff client={client} />}
                client={client}
                orgUrl={CLAUDE_ORG_INSTALL_URL}
                copyUrl={() => copyUrl(client.connector)}
                onStatus={updateMonthCalls}
              >
                <div className="connect-url" role="group" aria-label="Connector URL">
                  <code>{client.connector}</code>
                  <button
                    type="button"
                    className="connect-copy"
                    onClick={() => copyUrl(client.connector)}
                  >
                    <span aria-live="polite">
                      {copyState === 'copied' ? (
                        'Copied'
                      ) : (
                        <>
                          Copy<span className="visually-hidden"> connector URL</span>
                        </>
                      )}
                    </span>
                  </button>
                </div>
                {copyState === 'blocked' && (
                  <p role="status">
                    Clipboard blocked. Select and copy the URL above, then paste it into the server
                    field.
                  </p>
                )}
              </SetupSteps>
            )}
          </SetupTabs>
        </div>
      </Lesson>
      <ResearchDemo />
      <ConnectGuide gemini={app === 'gemini'} />
    </main>
  );
};

export default ConnectPage;
