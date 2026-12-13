import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Dot } from '@/components/auction';
import { Button } from '@/components/button';
import { SwitchRow, TextField } from '@/components/inputs';
import { OwnerTagField } from '@/components/owner-tag-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { PlayerHit } from '@/lib/gameEdit';
import { money, teamMoney } from '@/shared/auction/rules';
import { PLAYS_COPY } from '@/shared/auction/tags';
import { MAX_AMOUNT, OWNER_MAX, SHORT_MAX, TEAM_COLORS, TEAM_MAX, type Auction, type Team, type TeamInput } from '@/shared/auction/types';

export type TeamSave = { input: TeamInput; tag: string | null; plays: boolean };

/**
 * Add or edit one team from the app's desk (website components/auction/desk/TeamsTab.tsx, TeamSheet):
 * name, short name, colour, owner's name, the owner's TapTurf profile tag, whether the owner also plays,
 * and the purse. The parent saves it (ops team_add / team_edit, then team_tag and team_owner_plays, each
 * checked by the server against the organiser's secret) and answers with what went wrong, if anything.
 */
export function TeamSheet({
  a,
  team,
  tagWas,
  playsWas,
  signedIn,
  takenTags,
  onSave,
  onRemove,
  onClose,
}: {
  a: Auction;
  team: Team | null;
  tagWas: string | null;
  playsWas: boolean;
  signedIn: boolean;
  takenTags: string[];
  onSave: (s: TeamSave) => Promise<string | null>;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const unit = a.settings.unit;
  const [name, setName] = useState(team?.name ?? '');
  const [short, setShort] = useState(team?.short ?? '');
  const [color, setColor] = useState(team?.color ?? TEAM_COLORS.find((c) => !a.teams.some((t) => t.color.toLowerCase() === c)) ?? TEAM_COLORS[0]);
  const [owner, setOwner] = useState(team?.owner ?? '');
  const [tag, setTag] = useState<PlayerHit | null>(tagWas ? { u: tagWas, name: `@${tagWas}`, photo: null } : null);
  const [plays, setPlays] = useState(playsWas);
  const [purse, setPurse] = useState(String(team?.purse ?? a.settings.purse));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const spent = team ? teamMoney(team, a.players, a.settings).spent : 0;

  const save = async () => {
    const clean = name.replace(/\s+/g, ' ').trim();
    const p = Number(purse);
    if (!clean) return setError('Give the team a name.');
    if (a.teams.some((t) => t.id !== team?.id && t.name.toLowerCase() === clean.toLowerCase())) return setError(`Another team is already called "${clean}".`);
    if (!Number.isInteger(p) || p < 1 || p > MAX_AMOUNT) return setError('Give the purse as a whole number, 1 or more.');
    if (team && p < spent) return setError(`${team.name} has already spent ${money(spent, unit)}, so its purse can't be less than that.`);
    if (plays && !owner.trim() && !tag) return setError(PLAYS_COPY.needsName);
    setError(null);
    setBusy(true);
    const why = await onSave({ input: { name: clean, short: short.trim().toUpperCase() || null, color, owner: owner.replace(/\s+/g, ' ').trim() || null, purse: p }, tag: tag?.u ?? null, plays });
    setBusy(false);
    if (why) setError(why);
    else onClose();
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.head}>
            <ThemedText type="subtitle">{team ? `Edit ${team.name}` : 'Add a team'}</ThemedText>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={styles.close}>
              <ThemedText type="smallBold">Close</ThemedText>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <TextField label="Team name" value={name} onChangeText={setName} maxLength={TEAM_MAX} />
            <TextField
              label="Short name (optional)"
              value={short}
              onChangeText={(v) => setShort(v.replace(/[^a-z0-9]/gi, ''))}
              maxLength={SHORT_MAX}
              autoCapitalize="characters"
              hint="Up to 4 letters, shown where space is tight."
            />
            <ThemedText type="smallBold">Colour</ThemedText>
            <View style={styles.colors}>
              {TEAM_COLORS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setColor(c)}
                  accessibilityRole="button"
                  accessibilityLabel={`Colour ${c}`}
                  accessibilityState={{ selected: color === c }}
                  style={[styles.swatch, color === c && { borderColor: theme.text }]}>
                  <Dot color={c} size={20} />
                </Pressable>
              ))}
            </View>
            <TextField label="Owner's name (optional)" value={owner} onChangeText={setOwner} maxLength={OWNER_MAX} placeholder="Who bids for this team" />
            <OwnerTagField
              tag={tag}
              signedIn={signedIn}
              taken={takenTags}
              onPick={(h) => {
                setTag(h);
                if (!owner.trim()) setOwner(h.name.slice(0, OWNER_MAX));
              }}
              onClear={() => setTag(null)}
            />
            <SwitchRow label={PLAYS_COPY.toggle} value={plays} onChange={setPlays} />
            <ThemedText type="small" themeColor="textSecondary">
              {PLAYS_COPY.toggleSub}
            </ThemedText>
            <TextField
              label="Purse"
              value={purse}
              onChangeText={(v) => setPurse(v.replace(/[^0-9]/g, '').slice(0, 11))}
              keyboardType="number-pad"
              hint={team && spent > 0 ? `${money(Number(purse) || 0, unit)}. Spent so far: ${money(spent, unit)}.` : money(Number(purse) || 0, unit)}
            />
            {error ? (
              <View accessibilityRole="alert" style={[styles.warn, { borderColor: theme.danger }]}>
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {error}
                </ThemedText>
              </View>
            ) : null}
            <Button label={busy ? 'Saving...' : team ? 'Save team' : 'Add team'} onPress={() => void save()} disabled={busy} />
            {team && onRemove ? (
              <Pressable onPress={onRemove} disabled={busy} accessibilityRole="button" style={styles.remove}>
                <ThemedText type="smallBold" style={{ color: theme.danger }}>
                  Remove this team
                </ThemedText>
              </Pressable>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.four, paddingVertical: Spacing.three },
  close: { minHeight: 44, justifyContent: 'center' },
  body: { padding: Spacing.four, gap: Spacing.three, paddingBottom: Spacing.six },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  warn: { borderWidth: 1.5, borderRadius: 12, padding: Spacing.three, backgroundColor: 'rgba(220, 38, 38, 0.08)' },
  remove: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
