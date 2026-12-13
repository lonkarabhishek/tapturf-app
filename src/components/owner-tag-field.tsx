import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { TextField } from '@/components/inputs';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { searchPlayers, type PlayerHit } from '@/lib/gameEdit';

/**
 * Tag a team owner's TapTurf profile (website components/auction/desk/TeamsTab.tsx,
 * LinkPlayer). Searches GET /api/players/search, which only finds people who let
 * others find them. The tag itself is saved by the server with the organiser's
 * secret (op team_tag); this field only picks the username.
 */
export function OwnerTagField({
  tag,
  signedIn,
  taken,
  onPick,
  onClear,
  label = "Tag the owner's TapTurf profile (optional)",
  hint = "Their profile is linked from this team on the auction's page. Bidding still needs the team's link. Only people who let others find them show up.",
  tagged = 'tagged as owner',
}: {
  tag: PlayerHit | null;
  signedIn: boolean;
  taken: string[];
  onPick: (h: PlayerHit) => void;
  onClear: () => void;
  label?: string;
  hint?: string;
  tagged?: string;
}) {
  const theme = useTheme();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ q: string; hits: PlayerHit[] } | null>(null);
  const query = q.trim().replace(/^@/, '');
  const ready = signedIn && !tag && query.length >= 2 && query.length <= 30;

  useEffect(() => {
    if (!ready) return;
    let on = true;
    const t = setTimeout(async () => {
      const hits = await searchPlayers(query);
      if (on) setRes({ q: query, hits });
    }, 300);
    return () => {
      on = false;
      clearTimeout(t);
    };
  }, [ready, query]);

  if (tag)
    return (
      <View style={[styles.chip, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        {tag.photo ? <Image source={{ uri: tag.photo }} style={styles.photo} /> : <View style={[styles.photo, { backgroundColor: theme.border }]} />}
        <View style={styles.flex}>
          <ThemedText type="smallBold">@{tag.u}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {tag.name} · {tagged}
          </ThemedText>
        </View>
        <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel={`Remove the tag @${tag.u}`} hitSlop={8} style={styles.clear}>
          <ThemedText type="smallBold" style={{ color: theme.danger }}>
            Remove
          </ThemedText>
        </Pressable>
      </View>
    );

  const current = ready && res && res.q === query ? res.hits : null;
  return (
    <View>
      <TextField
        label={label}
        value={q}
        onChangeText={setQ}
        maxLength={30}
        autoCapitalize="none"
        autoCorrect={false}
        editable={signedIn}
        placeholder={signedIn ? 'Search by name or @username' : 'Sign in to tag a profile'}
        hint={hint}
      />
      {ready && !current ? <ActivityIndicator style={styles.wait} /> : null}
      {current && current.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          No one found for “{query}”.
        </ThemedText>
      ) : null}
      {current?.map((h) => {
        const used = taken.includes(h.u);
        return (
          <Pressable
            key={h.u}
            disabled={used}
            onPress={() => {
              onPick(h);
              setQ('');
            }}
            accessibilityRole="button"
            accessibilityLabel={used ? `@${h.u}, already taken here` : `Tag @${h.u}, ${h.name}`}
            style={[styles.hit, { borderColor: theme.border, opacity: used ? 0.5 : 1 }]}>
            {h.photo ? <Image source={{ uri: h.photo }} style={styles.photo} /> : <View style={[styles.photo, { backgroundColor: theme.border }]} />}
            <View style={styles.flex}>
              <ThemedText type="smallBold">{h.name}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                @{h.u}
                {used ? ' · already taken here' : ''}
              </ThemedText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.two },
  hit: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: Radius.card, padding: Spacing.two, marginTop: Spacing.one, minHeight: 48 },
  photo: { width: 32, height: 32, borderRadius: 16 },
  flex: { flex: 1, minWidth: 0 },
  clear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.two },
  wait: { marginTop: Spacing.one },
});
