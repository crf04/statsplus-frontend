import { useEffect, useId, useState } from 'react';
import { Link, useMatch } from 'react-router-dom';
import { X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiClient, getApiUrl } from '../config';
import './ConnectPrompt.css';

// Whether an account has ever used the connector: 'connected', 'not connected',
// or 'unknown' when the backend omits the field or the read fails.
const readConnection = () =>
  apiClient.get(getApiUrl('MCP_STATUS')).then(
    ({ data }) => {
      if (data?.connected === true) return 'connected';
      return data?.connected === false ? 'not connected' : 'unknown';
    },
    () => 'unknown',
  );

const dismissalKey = (uid) => 'courtai:connect-prompt-dismissed:' + uid;
const wasDismissed = (uid) => {
  try {
    return window.localStorage.getItem(dismissalKey(uid)) === 'true';
  } catch {
    return false;
  }
};

export default function ConnectPrompt() {
  const { currentUser } = useAuth();
  return currentUser ? <Prompt key={currentUser.uid} uid={currentUser.uid} /> : null;
}

function Prompt({ uid }) {
  const onConnect = Boolean(useMatch('/connect'));
  const [dismissed, setDismissed] = useState(() => wasDismissed(uid));
  const [status, setStatus] = useState('unknown');
  const id = useId();

  // Read once per page load, and again after a visit to Connect, where the
  // account may have connected.
  useEffect(() => {
    if (dismissed || onConnect) return undefined;
    let current = true;
    readConnection().then((next) => current && setStatus(next));
    return () => {
      current = false;
      setStatus('unknown');
    };
  }, [dismissed, onConnect]);

  if (dismissed || onConnect || status !== 'not connected') return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(dismissalKey(uid), 'true');
    } catch {
      // Storage is unavailable; the prompt stays hidden for this page load.
    }
  };

  return (
    <aside className="connect-prompt" aria-labelledby={id}>
      <p id={id}>Use CourtAI in Claude or ChatGPT</p>
      <Link to="/connect#guide-setup">Set it up</Link>
      <button type="button" onClick={dismiss} aria-label="Dismiss">
        <X size={16} aria-hidden="true" />
      </button>
    </aside>
  );
}
