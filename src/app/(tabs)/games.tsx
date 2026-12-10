import { Caption, Card, Row, Screen } from '@/components/ui';

export default function GamesScreen() {
  return (
    <Screen>
      <Card>
        <Caption>Pickup games from tapturf.in will show here.</Caption>
      </Card>
      <Row icon="list-outline" title="Find a game" subtitle="By sport and skill level" badge="Soon" />
      <Row icon="hand-right-outline" title="Request to join" subtitle="Needs sign-in" badge="Soon" />
      <Row icon="add-circle-outline" title="Host a game" subtitle="Four quick steps" badge="Soon" />
    </Screen>
  );
}
