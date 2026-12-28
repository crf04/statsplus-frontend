import { useCallback, useEffect, useRef, useState } from 'react';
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

async function lastSuccess(uid, onStatus) {
  const { data } = await apiClient.get(getApiUrl('MCP_STATUS'), { expectedUserId: uid });
  onStatus?.(data);
  const value = data?.last_success_at;
  if (value === null) return null;
  if (
    typeof value !== 'string' ||
    !isCalendarDate(value.slice(0, 10)) ||
    !/^T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(\.\d{1,6})?\+00:00$/.test(value.slice(10))
  ) {
    throw new Error('Invalid connector activity');
  }
  return Date.parse(value);
}

export default function ConnectionCheck({ startedAt, onStatus }) {
  const { currentUser } = useAuth();
  return currentUser ? (
    <Activity
      key={currentUser.uid}
      uid={currentUser.uid}
      startedAt={startedAt}
      onStatus={onStatus}
    />
  ) : (
    <LoginButton size="sm" label="Sign in to check activity" />
  );
}

function Activity({ uid, startedAt, onStatus }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(false);
  const pending = useRef(false);
  const check = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const last = await lastSuccess(uid, onStatus);
      // This endpoint reports account-wide calls. An older call cannot prove
      // this setup, nor can we identify which client made a fresh call.
      if (last !== null && last >= startedAt) {
        setSuccess(true);
        setStatus(
          'New CourtAI activity! A request succeeded on this account at ' +
            time.format(last) +
            ' ET. This includes calls from any chat app.',
        );
      } else {
        setStatus(
          last === null
            ? 'No successful call recorded in the past 24 hours. Send the question, then come back here.'
            : 'Last successful call from any chat app was ' +
                time.format(last) +
                ' ET. Send the question to check for new activity.',
        );
      }
    } catch {
      setStatus('Couldn’t check activity. Try again or check for the CourtAI result in your chat.');
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }, [uid, startedAt, onStatus]);

  useEffect(() => {
    if (success) return undefined;
    // Only the last step mounts this check. Return trips from the chat can
    // precede the usage event, so allow a short follow-up without polling.
    let retry;
    const onReturn = () => {
      check();
      clearTimeout(retry);
      retry = setTimeout(() => {
        if (!document.hidden) check();
      }, 5000);
    };
    check();
    window.addEventListener('focus', onReturn);
    return () => {
      window.removeEventListener('focus', onReturn);
      clearTimeout(retry);
    };
  }, [check, success]);

  return (
    <>
      {!success && (
        <button className="guide-copy" type="button" disabled={busy} onClick={check}>
          {busy ? 'Checking…' : 'Check activity'}
        </button>
      )}
      <p className={success ? 'setup-success' : undefined} role="status">
        {status}
      </p>
    </>
  );
}
