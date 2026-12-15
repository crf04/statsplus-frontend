import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import CopyPrompt from './CopyPrompt';
import ConnectionCheck from './ConnectionCheck';

const QUESTION = 'Use CourtAI to show Cade Cunningham’s assists matchup against Charlotte.';

const GEMINI_QUESTION =
  'Show Daniss Jenkins’s assists in the 2025-26 season without Cade Cunningham. Include the interactive CourtAI chart link.';

function FirstQuestion({ client, startedAt }) {
  const claude = client.id === 'claude';
  const gemini = client.id === 'gemini';
  const question = gemini ? GEMINI_QUESTION : QUESTION;
  const chatUrl = gemini ? 'https://gemini.google.com/app' : 'https://chatgpt.com/';
  return (
    <div className="first-question">
      <p>{question}</p>
      <div className="demo-actions">
        <CopyPrompt text={question} label="Copy question" />
        <a
          href={claude ? 'https://claude.ai/new?q=' + encodeURIComponent(question) : chatUrl}
          target="_blank"
          rel="noreferrer"
        >
          {claude ? 'Open in Claude' : 'Open ' + client.name} ↗
        </a>
      </div>
      <p>
        A CourtAI result in your chat confirms setup. You can also check recent activity here using
        the same Google account.
      </p>
      <ConnectionCheck startedAt={startedAt} />
    </div>
  );
}

// The highlighted control is an illustration, not a live form or an embedded sign-in.
function Illustration({ app, example: [heading, hint, target] }) {
  return (
    <div className="setup-example" aria-hidden="true">
      <small>{app} · Illustration</small>
      <div className="setup-window">
        <b>{heading}</b>
        <span>{hint}</span>
        <strong>
          {target}
          <svg width="23" height="25" viewBox="0 0 23 25">
            <path
              d="M2 2L20 13L13 14L18 22L14 24L9 16L4 21Z"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </strong>
      </div>
    </div>
  );
}

export default function SetupSteps({ client, orgUrl, copyUrl, handoff, children }) {
  const { id: app, setupUrl } = client;
  const navigate = useNavigate();
  const { search } = useLocation();
  const attemptKey = 'courtai:first-question:' + app;
  // Google sign-in navigates away. Keep just the start of this attempt in the
  // same tab so a pre-redirect result is still recognized on return.
  const [startedAt, setStartedAt] = useState(() => {
    const now = Date.now();
    if (!new URLSearchParams(search).has('step')) return now;
    try {
      const saved = Number(sessionStorage.getItem(attemptKey));
      if (saved > now - 15 * 60 * 1000 && saved <= now) return saved;
    } catch {
      // The guide also works with browser storage disabled.
    }
    return now;
  });
  const [all, setAll] = useState(false);
  const claude = app === 'claude';
  const gemini = app === 'gemini';
  function launch() {
    setStartedAt(Date.now());
    if (!claude) copyUrl();
  }
  const steps = gemini
    ? [
        {
          title: 'Open Gemini on your computer',
          body: (
            <>
              <a href={setupUrl} onClick={launch} target="_blank" rel="noreferrer">
                Copy URL and open Connectors
              </a>
              . Under <strong>Custom apps</strong>, select <strong>+ Custom</strong> or{' '}
              <strong>Add a custom app</strong>.
            </>
          ),
          example: ['Connectors', 'Custom apps', '+ Custom'],
        },
        {
          title: 'Paste the CourtAI URL',
          body: (
            <>
              Paste the address below into the <strong>MCP server URL</strong> field. Leave advanced
              settings alone and select <strong>Next</strong>.
            </>
          ),
          example: ['Add a custom app', client.connector, 'Next'],
        },
        {
          title: 'Review and connect',
          body: (
            <>
              Review what Gemini can share with CourtAI. If you agree, select{' '}
              <strong>Connect</strong> and sign in with the Google account you use for CourtAI.
            </>
          ),
          example: ['Connect to CourtAI', 'Review access', 'Connect'],
        },
        {
          title: 'Try your first question',
          body: (
            <>
              Type <strong>@</strong> in Gemini, choose <strong>CourtAI</strong> and send this
              question. Follow the link in the answer to explore the chart in CourtAI. You can now
              use CourtAI in the Gemini mobile app too.
            </>
          ),
          example: ['New chat', '@   Choose an app', 'CourtAI'],
        },
      ]
    : claude
      ? [
          {
            title: 'Open the prefilled form',
            body: (
              <>
                <a href={setupUrl} onClick={launch} target="_blank" rel="noreferrer">
                  Add CourtAI to Claude
                </a>
                . In <strong>Add custom connector</strong>, check the address below and select{' '}
                <strong>Continue</strong>.
              </>
            ),
            example: ['Add custom connector', 'CourtAI   ·   mcp.courtai.app/mcp', 'Continue'],
          },
          {
            title: 'Review sign-in settings',
            body: (
              <>
                Choose <strong>OAuth</strong> if it isn’t already selected. If Claude asks how to
                register, choose <strong>Automatic registration (DCR)</strong>. Select{' '}
                <strong>Add</strong>.
              </>
            ),
            example: ['Sign-in method', 'OAuth   ·   Automatic registration', 'Add'],
          },
          {
            title: 'Sign in to CourtAI',
            body: (
              <>
                Select <strong>Connect</strong> next to CourtAI. Sign in with the Google account you
                use for CourtAI and review the access request.
              </>
            ),
            example: ['Connectors', 'CourtAI', 'Connect'],
          },
          {
            title: 'Try your first question',
            body: (
              <>
                In a new chat, use <strong>+ → Connectors</strong> to turn on CourtAI, then send
                this question.
              </>
            ),
            example: ['New chat', '+   Connectors', '✓   CourtAI'],
          },
        ]
      : [
          {
            title: 'Open Plugins on the web',
            body: (
              <>
                <a href={setupUrl} onClick={launch} target="_blank" rel="noreferrer">
                  Copy URL and open Plugins
                </a>
                . Choose <strong>Plugins → Add → Add custom MCP server</strong>.
              </>
            ),
            example: ['Plugins', '+   Add', 'Add custom MCP server'],
          },
          {
            title: 'Enter the server details',
            body: (
              <>
                Name it CourtAI, paste the address below in <strong>Server URL</strong> and choose{' '}
                <strong>OAuth</strong>. If asked how to register, select{' '}
                <strong>Dynamic Client Registration (DCR)</strong>.
              </>
            ),
            example: ['CourtAI', 'Server URL   ·   mcp.courtai.app/mcp', 'OAuth'],
          },
          {
            title: 'Review and sign in',
            body: (
              <>
                Read the notice and, if you agree, check the box. Select{' '}
                <strong>Create as a plugin</strong>, then <strong>Continue to CourtAI</strong>. Sign
                in with the Google account you use for CourtAI.
              </>
            ),
            example: ['CourtAI', '☑   I understand and want to continue', 'Create as a plugin'],
          },
          {
            title: 'Try your first question',
            body: (
              <>
                Install CourtAI from <strong>Personal</strong> if asked. Start a chat, type{' '}
                <strong>@</strong>, choose <strong>CourtAI</strong> and send this question.
              </>
            ),
            example: ['New chat', '@   Choose a plugin', 'CourtAI'],
          },
        ];
  const requested = Number(new URLSearchParams(search).get('step')) - 1;
  const index = steps[requested] ? requested : 0;
  const final = index === steps.length - 1;

  function goTo(next) {
    if (next > 0) {
      try {
        sessionStorage.setItem(attemptKey, String(startedAt));
      } catch {
        // The URL still restores the selected step on return.
      }
    }
    setAll(false);
    navigate('?app=' + app + '&step=' + (next + 1) + '#guide-setup', { replace: true });
  }

  return (
    <>
      {index === 0 && handoff}
      <div className="setup-layout">
        <div className="setup-instruction">
          <div className="setup-progress">
            <span>{all ? 'All steps' : `Step ${index + 1} of ${steps.length}`}</span>
            <button type="button" onClick={() => setAll(!all)}>
              {all ? 'Guide me step by step' : 'Show all steps'}
            </button>
          </div>
          <ol className="connect-steps" start={all ? 1 : index + 1} aria-live="polite">
            {(all ? steps : [steps[index]]).map(({ title, body }) => (
              <li key={title}>
                <strong>{title}</strong>
                <div>{body}</div>
              </li>
            ))}
          </ol>
          {(all || index < 2) && children}
          {!all && final && <FirstQuestion client={client} startedAt={startedAt} />}
          <div className="demo-actions setup-nav">
            {all ? (
              <button className="connect-copy" type="button" onClick={() => goTo(steps.length - 1)}>
                Try your first question
              </button>
            ) : (
              <>
                {index > 0 && (
                  <button className="guide-copy" type="button" onClick={() => goTo(index - 1)}>
                    Back
                  </button>
                )}
                {!final && (
                  <button
                    className="connect-copy"
                    type="button"
                    aria-label="Next step"
                    onClick={() => goTo(index + 1)}
                  >
                    Next step →
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        {!all && <Illustration app={client.name} example={steps[index].example} />}
      </div>
      {(all || index === 0) &&
        (gemini ? (
          <p className="connect-note">
            Missing Custom apps? Google requires a personal US account, age 18+, English and History
            turned on.{' '}
            <a
              href="https://support.google.com/gemini/answer/17209137?hl=en"
              target="_blank"
              rel="noreferrer"
            >
              Check eligibility
            </a>
          </p>
        ) : claude ? (
          <p className="connect-note">
            On Team or Enterprise, an Owner adds CourtAI with the{' '}
            <a href={orgUrl} target="_blank" rel="noreferrer">
              organization install link
            </a>
            . Members can then connect from Customize → Connectors.
          </p>
        ) : (
          <>
            <p className="connect-note">
              Custom server setup isn’t available in the phone app. If Add is missing, check your
              plan or workspace permissions.
            </p>
            <details className="demo-zip">
              <summary>Try the experimental ChatGPT download</summary>
              <p>
                If Plugins offers Add ZIP file, import these settings and sign in. If the import
                fails, follow the steps above.
              </p>
              <a href="/courtai-chatgpt.zip" download>
                Download CourtAI for ChatGPT (.zip)
              </a>
            </details>
          </>
        ))}
    </>
  );
}
