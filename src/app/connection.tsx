import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Caption, Card, PillButton, Screen } from '@/components/ui';
import { Colors, Spacing, Type } from '@/constants/theme';
import { runChecks, type Check } from '@/lib/checks';

/**
 * Proves the app reaches the same backend as the website: two public
 * tapturf.in API routes and one public Supabase read. Nothing is written.
 */
export default function ConnectionScreen() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [round, setRound] = useState(0);
  const running = checks === null;

  // Each press of "Run again" bumps the round; the effect runs the checks for it.
  useEffect(() => {
    let live = true;
    runChecks().then((c) => live && setChecks(c));
    return () => {
      live = false;
    };
  }, [round]);

  const run = useCallback(() => {
    setChecks(null);
    setRound((r) => r + 1);
  }, []);

  return (
    <Screen>
      <Caption>Reads only. Nothing is saved to TapTurf.</Caption>
      <View style={{ height: Spacing.md }} />
      {running ? <ActivityIndicator color={Colors.primary} style={{ marginVertical: Spacing.xl }} /> : null}
      {checks?.map((c) => (
        <Card key={c.name}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
            <Ionicons
              name={c.ok ? 'checkmark-circle' : 'close-circle'}
              size={22}
              color={c.ok ? Colors.success : Colors.danger}
            />
            <Text style={[Type.body, { fontWeight: '700', flex: 1 }]}>{c.name}</Text>
            <Caption>{c.ms} ms</Caption>
          </View>
          <Text style={[Type.caption, { marginTop: Spacing.xs }]}>{c.detail}</Text>
        </Card>
      ))}
      <View style={{ height: Spacing.md }} />
      <PillButton label={running ? 'Checking…' : 'Run again'} onPress={run} disabled={running} />
    </Screen>
  );
}
