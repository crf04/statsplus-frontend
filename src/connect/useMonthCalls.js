import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { apiClient, getApiUrl } from '../config';

const easternMonth = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  timeZone: 'America/New_York',
});

const describe = (data) => {
  const calls = data?.month_calls;
  if (data?.connected !== true || !Number.isInteger(calls) || calls < 0) return null;
  return (
    `${calls.toLocaleString('en-US')} ${calls === 1 ? 'call' : 'calls'} ` +
    `in ${easternMonth.format(new Date())}, across all your chat apps.`
  );
};

// The signed-in account's successful connector calls this Eastern month, as a
// sentence (crf04/statsplus#643). Null until known, and for good when the account
// never connected or the count is missing. The second value takes a connector
// status read elsewhere on the page, such as the activity check's.
export default function useMonthCalls() {
  const uid = useAuth().currentUser?.uid;
  // Kept per account, so a late answer never shows under the next one.
  const [lines, setLines] = useState({});
  const update = useCallback(
    (status) => setLines((known) => ({ ...known, [uid]: describe(status) })),
    [uid],
  );
  useEffect(() => {
    if (!uid) return undefined;
    apiClient.get(getApiUrl('MCP_STATUS'), { expectedUserId: uid }).then(
      // A count that arrived first is newer than this answer.
      ({ data }) => setLines((known) => (known[uid] ? known : { ...known, [uid]: describe(data) })),
      () => {},
    );
    return () => setLines({});
  }, [uid]);
  return [lines[uid] ?? null, update];
}
