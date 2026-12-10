import { Caption, Card, Row, Screen, SectionTitle, type IconName } from '@/components/ui';

type Tool = { icon: IconName; title: string; subtitle: string };

// The website's free tools in Release 1 scope (plan: "What exists today").
const CRICKET: Tool[] = [
  { icon: 'disc-outline', title: 'Cricket toss', subtitle: 'Flip the coin, call heads or tails' },
  { icon: 'stopwatch-outline', title: 'Umpire counter', subtitle: 'Balls and overs, one tap each' },
  { icon: 'radio-outline', title: 'Live cricket scorer', subtitle: 'Ball by ball, shared as a live link' },
  { icon: 'time-outline', title: 'Turf session', subtitle: 'Running result for a turf slot' },
  { icon: 'calculator-outline', title: 'NRR calculator', subtitle: 'Net run rate for a points table' },
  { icon: 'shuffle-outline', title: 'Team generator', subtitle: 'Split players into fair teams' },
  { icon: 'wallet-outline', title: 'Match expense splitter', subtitle: 'Who owes what for the turf' },
  { icon: 'image-outline', title: 'Scorecard maker', subtitle: 'A result card to share' },
];

const OTHER: Tool[] = [
  { icon: 'football-outline', title: 'Sport scoreboards', subtitle: 'Football, basketball, badminton and more' },
  { icon: 'game-controller-outline', title: 'Arcade', subtitle: 'Smash the window' },
];

export default function ToolsScreen() {
  return (
    <Screen>
      <Card>
        <Caption>
          The app is being built. The tools below are listed so you can see the layout; they start working one by one
          over the next sessions.
        </Caption>
      </Card>
      <SectionTitle>Cricket</SectionTitle>
      {CRICKET.map((t) => (
        <Row key={t.title} icon={t.icon} title={t.title} subtitle={t.subtitle} badge="Soon" />
      ))}
      <SectionTitle>Other sports and fun</SectionTitle>
      {OTHER.map((t) => (
        <Row key={t.title} icon={t.icon} title={t.title} subtitle={t.subtitle} badge="Soon" />
      ))}
    </Screen>
  );
}
