export const CONNECTOR_URL = 'https://mcp.courtai.app/mcp';

export const geminiConnector = (hostname = window.location.hostname) => {
  if (hostname === 'www.courtai.app' || hostname === 'courtai.app') return CONNECTOR_URL;
  if (['staging.courtai.app', 'localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
    return 'https://mcp-staging.courtai.app/mcp';
  }
  return null;
};

export const chatApps = geminiConnector() ? 'Claude, ChatGPT or Gemini' : 'Claude or ChatGPT';
export const GEMINI_CHAT_URL = 'https://gemini.google.com/app';
