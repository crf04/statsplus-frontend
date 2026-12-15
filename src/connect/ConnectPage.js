import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ConnectGuide, { Lesson } from './ConnectGuide';
import ResearchDemo from './ResearchDemo';
import SetupSteps from './SetupSteps';
import CopyPrompt from './CopyPrompt';
import SetupTabs from './SetupTabs';
import './ConnectPage.css';

// The page always describes the production connector, so this is not an
// environment setting. The copy button reads the same constant the page shows.
export const CONNECTOR_URL = 'https://mcp.courtai.app/mcp';

// Claude's install links open its Add custom connector dialog with the name and URL filled in;
// the admin path opens the organization-wide dialog for a Team or Enterprise Owner.
const claudeInstallLink = (path) =>
  `https://claude.ai/${path}?modal=add-custom-connector&connectorName=CourtAI` +
  `&connectorUrl=${encodeURIComponent(CONNECTOR_URL)}`;
const CLAUDE_INSTALL_URL = claudeInstallLink('customize/connectors');
const CLAUDE_ORG_INSTALL_URL = claudeInstallLink('admin-settings/connectors');

const COPIED_MS = 2000;

const PLUGINS = 'https://chatgpt.com/plugins';
const CLIENTS = [
  { id: 'claude', name: 'Claude' },
  { id: 'chatgpt', name: 'ChatGPT' },
];

function Handoff({ client }) {
  const url = window.location.origin + '/connect?app=' + client + '#guide-setup';
  return (
    <div className="demo-handoff">
      <strong>Continue on your computer</strong>
      <span>
        Send yourself the {client === 'claude' ? 'Claude' : 'ChatGPT'} setup guide. Use the same
        Google account you use for CourtAI.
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
  const { search } = useLocation();
  const app = new URLSearchParams(search).get('app') === 'chatgpt' ? 'chatgpt' : 'claude';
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

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(CONNECTOR_URL);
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
  function start(client) {
    select(client);
    if (client === 'chatgpt') copyUrl();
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
            Get NBA matchups, game logs and charts in the chat app you already use.
          </p>
          <a className="try-link" href="#try">
            Try before connecting ↓
          </a>
        </div>
        <div className="demo-start">
          <a
            href={CLAUDE_INSTALL_URL}
            aria-label="Connect to Claude"
            target="_blank"
            rel="noreferrer"
            onClick={() => start('claude')}
          >
            <strong>Connect to Claude ↗</strong>
            <span>Opens a prefilled form</span>
          </a>
          <a
            href={PLUGINS}
            aria-label="Connect to ChatGPT"
            target="_blank"
            rel="noreferrer"
            onClick={() => start('chatgpt')}
          >
            <strong>Connect to ChatGPT ↗</strong>
            <span>Copies the URL and opens Plugins</span>
          </a>
        </div>
      </div>
      <Lesson id="guide-setup">
        <div id="connect-setup">
          <SetupTabs
            clients={CLIENTS}
            label="Chat app"
            idPrefix="connect"
            selectedId={app}
            onSelect={select}
          >
            <SetupSteps
              key={app + launch}
              handoff={<Handoff client={app} />}
              app={app}
              claudeUrl={CLAUDE_INSTALL_URL}
              orgUrl={CLAUDE_ORG_INSTALL_URL}
              pluginsUrl={PLUGINS}
              copyUrl={copyUrl}
            >
              <div className="connect-url" role="group" aria-label="Connector URL">
                <code>{CONNECTOR_URL}</code>
                <button type="button" className="connect-copy" onClick={copyUrl}>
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
          </SetupTabs>
        </div>
      </Lesson>
      <ResearchDemo />
      <ConnectGuide />
    </main>
  );
};

export default ConnectPage;
