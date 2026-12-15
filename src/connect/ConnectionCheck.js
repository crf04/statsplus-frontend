import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import LoginButton from '../components/Auth/LoginButton';
import { apiClient, getApiUrl } from '../config';
import { isCalendarDate } from '../calendarDate';

const time = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'America/New_York',
});

async function lastSuccess() {
  const { data } = await apiClient.get(getApiUrl('MCP_STATUS'));
  const value = data?.last_success_at;
  if (value === null)
    return 'No successful call recorded in the past 24 hours. Try the question in your chat, then check again.';
  if (
    typeof value !== 'string' ||
    !isCalendarDate(value.slice(0, 10)) ||
    !/^T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?\+00:00$/.test(value.slice(10))
  ) {
    throw new Error('Invalid connector activity');
  }
  return (
    'Last successful call on this account from any chat app was ' +
    time.format(new Date(value)) +
    ' ET.'
  );
}

export default function ConnectionCheck() {
  const { currentUser } = useAuth();
  return currentUser ? (
    <Activity key={currentUser.uid} />
  ) : (
    <LoginButton size="sm" label="Sign in to check activity" />
  );
}

function Activity() {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    setStatus('');
    try {
      setStatus(await lastSuccess());
    } catch {
      setStatus('Couldn’t check activity. Try again or check for the CourtAI result in your chat.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="guide-copy" type="button" disabled={busy} onClick={check}>
        {busy ? 'Checking…' : 'Check activity'}
      </button>
      <p role="status">{status}</p>
    </>
  );
}
