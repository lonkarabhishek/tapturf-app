import { useEffect, useMemo, useState } from 'react';
import { markStep } from '@/lib/started';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { TextField } from '@/components/inputs';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { calcNrr } from '@/shared/cricket/nrr';
import { logToolUse } from '@/lib/toolUse';
import { formatNrr, formatRate, parseOvers } from '@/shared/cricket/overs';

const runsOk = (v: number | null) => v != null && Number.isInteger(v) && v >= 0 && v <= 2000;
const toRuns = (s: string) => (s === '' ? null : Number(s));

/** Runs and overs for both sides in, run rates and net run rate out (the website's NrrCalculator). */
export default function NrrCalculatorScreen() {
  useEffect(() => markStep('tool'), []);
  const theme = useTheme();
  const [runsFor, setRunsFor] = useState('');
  const [oversFor, setOversFor] = useState('');
  const [runsAgainst, setRunsAgainst] = useState('');
  const [oversAgainst, setOversAgainst] = useState('');

  const pf = parseOvers(oversFor);
  const pa = parseOvers(oversAgainst);
  const rf = toRuns(runsFor);
  const ra = toRuns(runsAgainst);

  const result = useMemo(() => {
    if (!pf.ok || !pa.ok || !runsOk(rf) || !runsOk(ra)) return null;
    return calcNrr(rf!, pf.balls, ra!, pa.balls);
  }, [pf, pa, rf, ra]);

  // A net run rate worked out: one finished use per visit to this screen.
  const [visit] = useState(() => String(Date.now()));
  useEffect(() => {
    if (result) logToolUse('nrr_calculator', 'finished', { once: visit });
  }, [result, visit]);

  const oversError = (v: string, p: ReturnType<typeof parseOvers>) => (v !== '' && !p.ok ? p.error : null);
  const runsError = (v: string) => (v !== '' && !runsOk(toRuns(v)) ? 'Runs are a whole number, 0 to 2000' : null);
  const digits = (s: string) => s.replace(/[^0-9]/g, '');
  // Some keyboards type a comma for the decimal point: "5,3" is 5.3 overs, never 53.
  const oversText = (s: string) => s.replace(/,/g, '.').replace(/[^0-9.]/g, '');

  const nrrColor = result?.nrr != null && result.nrr < 0 ? theme.danger : theme.primary;

  return (
    <Screen>
      <Card style={styles.result}>
        <View style={styles.cols} accessibilityLiveRegion="polite">
          <View style={styles.col}>
            <ThemedText type="small" themeColor="textSecondary">
              Your run rate
            </ThemedText>
            <ThemedText style={styles.num}>{result ? formatRate(result.rrFor) : '0.00'}</ThemedText>
          </View>
          <View style={styles.col}>
            <ThemedText type="small" themeColor="textSecondary">
              Opponent
            </ThemedText>
            <ThemedText style={styles.num}>{result ? formatRate(result.rrAgainst) : '0.00'}</ThemedText>
          </View>
          <View style={styles.col}>
            <ThemedText type="small" themeColor="textSecondary">
              Net run rate
            </ThemedText>
            <ThemedText style={[styles.num, { color: nrrColor }]}>{result ? formatNrr(result.nrr) : '0.000'}</ThemedText>
          </View>
        </View>
      </Card>

      <ThemedText type="smallBold" style={{ color: theme.link }}>
        Your team
      </ThemedText>
      <TextField label="Runs scored" value={runsFor} onChangeText={(v) => setRunsFor(digits(v))} keyboardType="number-pad" placeholder="63" error={runsError(runsFor)} />
      <TextField label="Overs faced" value={oversFor} onChangeText={(v) => setOversFor(oversText(v))} keyboardType="decimal-pad" placeholder="6" hint="Like 6 or 5.3" error={oversError(oversFor, pf)} />

      <ThemedText type="smallBold" style={{ color: theme.danger }}>
        Opponent
      </ThemedText>
      <TextField label="Runs scored" value={runsAgainst} onChangeText={(v) => setRunsAgainst(digits(v))} keyboardType="number-pad" placeholder="54" error={runsError(runsAgainst)} />
      <TextField label="Overs faced" value={oversAgainst} onChangeText={(v) => setOversAgainst(oversText(v))} keyboardType="decimal-pad" placeholder="6" hint="The overs you bowled" error={oversError(oversAgainst, pa)} />

      <ThemedText type="small" themeColor="textSecondary">
        Net run rate is your runs per over minus the runs per over scored against you. If a side was all out, enter its full quota of overs, as the rules count it.
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  result: { paddingVertical: Spacing.four },
  cols: { flexDirection: 'row' },
  col: { flex: 1, alignItems: 'center', gap: Spacing.one },
  num: { fontSize: 26, lineHeight: 32, fontWeight: 800 },
});
