// The Gemini sign-in changes are deployed only on staging. Keep public builds
// from directing visitors to a test account link, even via ?app=gemini.
export const geminiAvailable = (hostname = window.location.hostname) =>
  ['staging.courtai.app', 'localhost', '127.0.0.1', '[::1]'].includes(hostname);

export const chatApps = geminiAvailable() ? 'Claude, ChatGPT or Gemini' : 'Claude or ChatGPT';
export const GEMINI_CHAT_URL = 'https://gemini.google.com/app';
