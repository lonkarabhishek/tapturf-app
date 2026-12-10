import { Caption, Card, Row, Screen } from '@/components/ui';

export default function LiveScreen() {
  return (
    <Screen>
      <Card>
        <Caption>Live matches from tapturf.in will show here.</Caption>
      </Card>
      <Row icon="pulse-outline" title="Live now" subtitle="Matches being scored right now" badge="Soon" />
      <Row icon="eye-outline" title="Follow a match" subtitle="Open a live link and watch the score" badge="Soon" />
      <Row icon="link-outline" title="My live links" subtitle="Matches you scored" badge="Soon" />
    </Screen>
  );
}
