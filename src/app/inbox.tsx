import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { AlertsList, RequestsList, inboxCounts, loadInbox, type InboxData } from '@/components/me-inbox';
import { TabBar } from '@/components/me-parts';
import { Loading, Notice } from '@/components/notice';
import { PushNudge } from '@/components/push-nudge';
import { Screen } from '@/components/screen';
import { useSession } from '@/lib/auth';
import { fetchProfile } from '@/lib/me';

/**
 * The Inbox, opened from the bell on Me: Requests (to answer, and the ones you
 * sent) and Alerts. ?tab=requests or ?tab=alerts opens on that tab.
 */

type Tab = 'requests' | 'alerts';
const TABS: { key: Tab; label: string }[] = [
  { key: 'requests', label: 'Requests' },
  { key: 'alerts', label: 'Alerts' },
];

type State = { kind: 'loading' } | { kind: 'login' } | { kind: 'error'; error: string } | { kind: 'ok'; data: InboxData };

export default function InboxScreen() {
  const session = useSession();
  const params = useLocalSearchParams<{ tab?: string }>();
  const asTab = (v?: string): Tab | null => (v === 'requests' || v === 'alerts' ? v : null);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab | null>(asTab(params.tab));

  const read = useCallback(async () => {
    const profile = await fetchProfile();
    if (!profile.ok) return setState(profile.login ? { kind: 'login' } : { kind: 'error', error: profile.error });
    setState({ kind: 'ok', data: await loadInbox(profile.data.id) });
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    const t = setTimeout(() => {
      if (session) void read();
      else setState({ kind: 'login' });
    }, 0);
    return () => clearTimeout(t);
  }, [session, read]);

  if (state.kind === 'loading') {
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  }
  if (state.kind === 'login') {
    return (
      <Screen>
        <Notice title="Sign in to see your requests and alerts" body="Sign in on the Me tab." actionLabel="Go to sign in" onRetry={() => router.replace('/me')} />
      </Screen>
    );
  }
  if (state.kind === 'error') {
    return (
      <Screen>
        <Notice title="Could not load your inbox" body={state.error} onRetry={() => void read()} />
      </Screen>
    );
  }

  const d = state.data;
  const n = inboxCounts(d);
  // With no tab asked for, open where there is something new: alerts when only alerts are waiting.
  const shown: Tab = tab ?? (n.requests === 0 && n.alerts > 0 ? 'alerts' : 'requests');
  return (
    <Screen
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await read();
        setRefreshing(false);
      }}>
      <PushNudge />
      <TabBar tabs={TABS} tab={shown} setTab={setTab} counts={n} />
      {shown === 'requests' ? <RequestsList d={d} reload={read} /> : <AlertsList d={d} reload={read} />}
    </Screen>
  );
}
