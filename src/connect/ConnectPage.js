import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ConnectGuide from './ConnectGuide';
import ResearchDemo from './ResearchDemo';
import ConnectionCheck from './ConnectionCheck';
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

const CLIENTS = [
  {
    id: 'claude',
    name: 'Claude',
    note: (
      <>
        Web or desktop app. On a Team or Enterprise plan, an Owner first adds CourtAI with the{' '}
        <a href={CLAUDE_ORG_INSTALL_URL} target="_blank" rel="noreferrer">
          organization install link
        </a>
        ; members then find it under <strong>Customize → Connectors</strong> and start at step 4.
      </>
    ),
    steps: [
      <>
        Select{' '}
        <a href={CLAUDE_INSTALL_URL} target="_blank" rel="noreferrer">
          <strong>Add CourtAI to Claude</strong>
        </a>
        . Claude opens <strong>Add custom connector</strong> with the name and URL filled in; check
        them and select Continue.
      </>,
      <>Review the authentication settings Claude detects and select Continue.</>,
      <>
        If asked for an OAuth client, choose <strong>Register automatically</strong>, then select
        Add.
      </>,
      <>Select Connect and sign in with Google, using your CourtAI account.</>,
      <>
        In a chat, open the <strong>+</strong> menu, choose <strong>Connectors</strong> and turn
        CourtAI on.
      </>,
    ],
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    note: (
      <>
        Use ChatGPT on the web. Custom server setup isn’t available in the phone app. If you don’t
        see the option, check your plan or workspace permissions.
      </>
    ),
    steps: [
      <>
        Open{' '}
        <a href="https://chatgpt.com/" target="_blank" rel="noreferrer">
          ChatGPT
        </a>{' '}
        and select <strong>Plugins → Add → Add custom MCP server</strong>.
      </>,
      <>
        Name it CourtAI, paste the connector URL into <strong>Server URL</strong> and choose{' '}
        <strong>OAuth</strong> for authentication.
      </>,
      <>
        Let ChatGPT discover the OAuth settings. If asked for a registration method, choose{' '}
        <strong>Dynamic Client Registration (DCR)</strong>.
      </>,
      <>
        Review the notice, check <strong>I understand and want to continue</strong>, then select{' '}
        <strong>Create as a plugin</strong>.
      </>,
      <>
        Select <strong>Continue to CourtAI</strong> and sign in with Google, using your CourtAI
        account.
      </>,
      <>
        Install CourtAI from Personal plugins if prompted. In a new chat, type <strong>@</strong>{' '}
        and select CourtAI.
      </>,
    ],
  },
];

const TEST_PROMPT = 'Use CourtAI to show Cade Cunningham’s assists matchup against Charlotte.';
const setupPath = (app) => '/connect?app=' + app + '#guide-setup';

function Setup({ client, children }) {
  const navigate = useNavigate();
  const desktopUrl = 'https://www.courtai.app' + setupPath(client);
  return (
    <>
      <SetupTabs
        clients={CLIENTS}
        label="Chat app"
        idPrefix="connect"
        selectedId={client}
        onSelect={(id) => navigate('?app=' + id, { replace: true })}
        guided
      />
      {children}
      {client === 'chatgpt' && (
        <details className="demo-zip">
          <summary>Try the experimental ChatGPT download</summary>
          <p>
            If Plugins shows <strong>Add ZIP file</strong>, import this file and sign in with
            Google. It contains CourtAI’s server settings and no credentials. Import support varies.
            If it fails, use the steps above.
          </p>
          <a href="/courtai-chatgpt.zip" download>
            Download CourtAI for ChatGPT (.zip)
          </a>
        </details>
      )}
      <div className="demo-handoff">
        <span>Continue on your computer</span>
        <CopyPrompt text={desktopUrl} label="Copy setup link" />
        <a href={'mailto:?subject=Set%20up%20CourtAI&body=' + encodeURIComponent(desktopUrl)}>
          Email setup link
        </a>
      </div>
      <div className="demo-test">
        <strong>Try your first question</strong>
        <p>{TEST_PROMPT}</p>
        <div className="demo-actions">
          <CopyPrompt text={TEST_PROMPT} label="Copy question" />
          {client === 'claude' && (
            <a
              href={'https://claude.ai/new?q=' + encodeURIComponent(TEST_PROMPT)}
              target="_blank"
              rel="noreferrer"
            >
              Open in Claude ↗
            </a>
          )}
        </div>
        <p>
          After you see a CourtAI result, check the time of your last successful call. Activity from
          any chat app can take a moment to appear.
        </p>
        <ConnectionCheck />
      </div>
    </>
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
  const [copied, setCopied] = useState(false);

  // A client-side route change moves no focus on its own.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  useScrollToHash();

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(CONNECTOR_URL);
      setCopied(true);
    } catch {
      // A blocked clipboard leaves the URL as selectable text beside the button.
    }
  };

  return (
    <main className="connect-page">
      <div className="connect-hero">
        <div className="connect-pitch">
          <p className="connect-eyebrow">CourtAI Connect</p>
          <h1 className="connect-title" tabIndex={-1} ref={headingRef}>
            Ask CourtAI from your chat
          </h1>
          <p className="connect-lede">
            Try a recorded NBA question or explore the latest slate. No sign-in or AI credits needed
            for this demo.
          </p>
        </div>
        <div className="demo-start">
          <a href={CLAUDE_INSTALL_URL} target="_blank" rel="noreferrer">
            Connect to Claude ↗
          </a>
          <Link to={setupPath('chatgpt')}>Set up ChatGPT ↓</Link>
          <Link to={setupPath('claude')}>Walk me through Claude setup</Link>
        </div>
      </div>
      <ResearchDemo />
      <ConnectGuide
        setup={
          <Setup client={app}>
            <div className="connect-url" role="group" aria-label="Connector URL">
              <code>{CONNECTOR_URL}</code>
              <button type="button" className="connect-copy" onClick={copyUrl}>
                <span aria-live="polite">
                  {copied ? (
                    'Copied'
                  ) : (
                    <>
                      Copy<span className="visually-hidden"> connector URL</span>
                    </>
                  )}
                </span>
              </button>
            </div>
          </Setup>
        }
      />
    </main>
  );
};

export default ConnectPage;
