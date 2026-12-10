import { Caption, Card, Row, Screen } from '@/components/ui';

export default function TurfsScreen() {
  return (
    <Screen>
      <Card>
        <Caption>The turfs nearest to you, with a Call button, will show here.</Caption>
      </Card>
      <Row icon="navigate-outline" title="Turfs near me" subtitle="Uses your location, only to sort by distance" badge="Soon" />
      <Row icon="call-outline" title="Call or WhatsApp a turf" subtitle="Straight from the turf page" badge="Soon" />
      <Row icon="map-outline" title="Directions" subtitle="Opens Google Maps or Apple Maps" badge="Soon" />
    </Screen>
  );
}
