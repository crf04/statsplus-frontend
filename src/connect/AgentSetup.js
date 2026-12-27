import CopyPrompt from './CopyPrompt';
import { CONNECTOR_URL } from './gemini';

const AGENT_INSTRUCTIONS = `Connect yourself to the CourtAI MCP server for NBA matchups, game logs, lines and injuries.
URL: ${CONNECTOR_URL} (streamable HTTP, OAuth, no API key).
Add it to your MCP settings, then tell me how to finish the Google sign-in in my browser. I don't need a CourtAI account first: signing in creates one.
Full instructions: https://courtai.app/llms.txt`;

const COMMANDS = [
  {
    name: 'Claude Code',
    code: `claude mcp add --transport http --scope user courtai ${CONNECTOR_URL}\nclaude mcp login courtai`,
  },
  {
    name: 'Codex',
    code: `codex mcp add courtai --url ${CONNECTOR_URL}`,
  },
  {
    name: 'Other agents (mcp.json)',
    code: `{"mcpServers": {"courtai": {"type": "http", "url": "${CONNECTOR_URL}"}}}`,
  },
];

const AgentSetup = () => (
  <div className="agent-setup">
    <p>
      <strong>Let your agent do it.</strong> Paste these instructions into Claude Code, Codex or
      another agent. You only sign in with Google at the end.
    </p>
    <div className="demo-actions">
      <CopyPrompt text={AGENT_INSTRUCTIONS} label="Copy instructions for your agent" />
    </div>
    <p>Or run it yourself:</p>
    {COMMANDS.map(({ name, code }) => (
      <div className="agent-command" key={name} role="group" aria-label={name}>
        <div>
          <strong>{name}</strong>
          <CopyPrompt text={code} label="Copy" />
        </div>
        <pre>{code}</pre>
      </div>
    ))}
    <p className="connect-note">New to CourtAI? Signing in with Google creates your account.</p>
  </div>
);

export default AgentSetup;
