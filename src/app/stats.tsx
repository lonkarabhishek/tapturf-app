import { Redirect } from 'expo-router';

/** The old Your stats screen: the stats now live on Me's Stats tab, so links here open it. */
export default function StatsRedirect() {
  return <Redirect href={{ pathname: '/me', params: { tab: 'stats' } }} />;
}
