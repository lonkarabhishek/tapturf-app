import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useSession } from '@/lib/auth';
import { fetchAlerts, fetchIncoming } from '@/lib/me';

/**
 * The number on the Me tab: unread alerts plus join requests waiting for
 * your answer (the same two reads as Requests and alerts). Read when the
 * account is known, when the app comes back to the front, every 2 minutes
 * while it is open, and when the inbox says something changed
 * (refreshUnread). Signed out, or not readable: nothing shown.
 */

const listeners = new Set<() => void>();
export function refreshUnread() {
  for (const l of listeners) l();
}

export function useUnreadCount(): number {
  const session = useSession();
  const uid = session?.user.id ?? null;
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!uid) {
      const t = setTimeout(() => setN(0), 0);
      return () => clearTimeout(t);
    }
    let live = true;
    const read = async () => {
      const [a, r] = await Promise.all([fetchAlerts(), fetchIncoming()]);
      if (!live) return;
      const alerts = a.ok ? a.data.unread : 0;
      const waiting = r.ok ? r.data.filter((x) => x.status === 'pending').length : 0;
      setN(alerts + waiting);
    };
    void read();
    const every = setInterval(() => void read(), 120_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void read());
    listeners.add(read);
    return () => {
      live = false;
      clearInterval(every);
      sub.remove();
      listeners.delete(read);
    };
  }, [uid]);
  return n;
}
