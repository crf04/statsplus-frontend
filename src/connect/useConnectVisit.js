import { useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { apiClient, getApiUrl } from '../config';

// Reports a signed-in visit to Connect (crf04/statsplus#641). The backend keeps
// one per account per day, and a lost report costs only the count.
export default function useConnectVisit() {
  const uid = useAuth().currentUser?.uid;
  useEffect(() => {
    if (!uid) return;
    apiClient.post(getApiUrl('CONNECT_VIEWED'), undefined, { expectedUserId: uid }).catch(() => {});
  }, [uid]);
}
