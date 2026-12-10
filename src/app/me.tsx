import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as Updates from 'expo-updates';
import { Text } from 'react-native';

import { Caption, Card, Row, Screen, SectionTitle } from '@/components/ui';
import { Type } from '@/constants/theme';

/** Set when an update is published (npm run publish), so the phone shows which day's build it is running. */
const BUILD_LABEL = process.env.EXPO_PUBLIC_BUILD_LABEL ?? 'local development';

function formatDate(d: Date | null): string | null {
  if (!d) return null;
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function MeScreen() {
  const published = formatDate(Updates.createdAt);
  return (
    <Screen>
      <Card>
        <Text style={Type.heading}>Sign in</Text>
        <Caption>Phone OTP and Google sign-in come next. Tools will keep working without an account.</Caption>
      </Card>

      <SectionTitle>Your stuff</SectionTitle>
      <Row icon="people-outline" title="Games" subtitle="Games you host or joined" badge="Soon" />
      <Row icon="mail-unread-outline" title="Requests" subtitle="Join requests" badge="Soon" />
      <Row icon="trophy-outline" title="Matches" subtitle="Everything from the free tools" badge="Soon" />
      <Row icon="person-outline" title="Profile" badge="Soon" />

      <SectionTitle>App</SectionTitle>
      <Row
        icon="pulse-outline"
        title="Connection check"
        subtitle="Test tapturf.in and the database from this phone"
        onPress={() => router.push('/connection')}
      />
      <Card style={{ marginTop: 16 }}>
        <Caption>Build: {BUILD_LABEL}</Caption>
        {published ? <Caption>Published: {published}</Caption> : null}
        <Caption>Version {Constants.expoConfig?.version ?? '?'}</Caption>
      </Card>
    </Screen>
  );
}
