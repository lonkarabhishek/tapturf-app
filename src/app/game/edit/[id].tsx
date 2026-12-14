import { router, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { gameClock, useNow } from '@/components/game-parts';
import { Icon } from '@/components/icons';
import { Segmented, Stepper, SwitchRow, TextField } from '@/components/inputs';
import { confirm } from '@/components/join-panel';
import { Loading, Notice } from '@/components/notice';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, Type } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth';
import {
  checkRemoval,
  cleanName,
  deleteGame,
  EXTRA_MAX,
  fetchWaitingTags,
  moveFields,
  nameProblem,
  NAMES_MAX,
  REMOVE_BLOCKED,
  saveGameEdit,
  searchPlayers,
  TAGS_MAX,
  toldLine,
  type GameChanges,
  type Move,
  type PlayerHit,
  type WaitingTag,
} from '@/lib/gameEdit';
import { addDaysIST, fetchGame, todayIST, type GameDetail } from '@/lib/games';
import { haptic } from '@/lib/haptics';
import { addMinutes, MAX_PLAYERS, MAX_PRICE, searchTurfs, type Skill, type TurfPick } from '@/lib/host';
import { CITIES } from '@/shared/cities';

/**
 * Edit game (the website's Edit game sheet on the game page): the host changes the day and time, players, price,
 * level, whether the turf is booked, moves it to another venue, and changes who is already confirmed (names,
 * people without names, tagged TapTurf players). One save sends it all to PATCH /api/games/<id>; the server
 * checks the host and every field, and tells the players and waiting requests. Delete game is at the bottom.
 * The game's first note is not edited (the host posts an update instead), as on the website.
 */

const SKILLS: { value: Skill; label: string }[] = [
  { value: 'all', label: 'Any' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Mid' },
  { value: 'advanced', label: 'Pro' },
];
const PRICES = [0, 50, 100, 150, 200, 300];
const DURATIONS = [60, 90, 120, 180];
const TIMES = Array.from({ length: 38 }, (_, i) => {
  const m = 5 * 60 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
});

const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '');
const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
function clock(t: string) {
  const [h, m] = t.split(':').map(Number);
  const h12 = h % 12 || 12;
  return `${m ? `${h12}:${String(m).padStart(2, '0')}` : h12} ${h >= 12 ? 'pm' : 'am'}`;
}
function dayLabel(d: string, today: string) {
  if (d === today) return 'Today';
  if (d === addDaysIST(today, 1)) return 'Tomorrow';
  return new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
const nowIST = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });

type Draft = { date: string; start: string; duration: number; max: number; price: string; skill: Skill; booked: boolean; names: string[]; extra: number; tags: PlayerHit[]; untag: string[] };

function draftOf(g: GameDetail): Draft {
  const start = hhmm(g.start_time) || '18:00';
  const end = hhmm(g.end_time);
  let duration = end ? mins(end) - mins(start) : 60;
  if (duration <= 0) duration += 24 * 60;
  return {
    date: g.date,
    start,
    duration: Math.min(Math.max(duration, 30), 23 * 60),
    max: g.max_players ?? 10,
    price: g.price_per_player ? String(g.price_per_player) : '',
    skill: (['all', 'beginner', 'intermediate', 'advanced'] as const).find((s) => s === g.skill_level) ?? 'all',
    booked: !!g.turf_booked,
    names: Array.isArray(g.confirmed_names) ? g.confirmed_names.filter((n) => typeof n === 'string' && n.trim()) : [],
    extra: Math.max(0, Number(g.confirmed_extra) || 0),
    tags: [],
    untag: [],
  };
}

export default function EditGameScreen() {
  const theme = useTheme();
  const navigation = useNavigation();
  const session = useSession();
  const now = useNow();
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = todayIST();

  const [game, setGame] = useState<GameDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<WaitingTag[]>([]);
  const [d, setD] = useState<Draft | null>(null);
  const [start0, setStart0] = useState<Draft | null>(null);
  const [move, setMove] = useState<Move | null>(null);
  const [moving, setMoving] = useState<'turf' | 'venue' | null>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<TurfPick[]>([]);
  const [venue, setVenue] = useState({ name: '', address: '', area: '', city: '' });
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [tagQuery, setTagQuery] = useState('');
  const [hits, setHits] = useState<PlayerHit[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeNote, setRemoveNote] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // The start times open at the game's own time, not at 5 am.
  const timeRow = useRef<ComponentRef<typeof ScrollView>>(null);
  const [scrolled, setScrolled] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: 'Edit game' });
  }, [navigation]);

  useEffect(() => {
    let live = true;
    (async () => {
      const [r, tags] = await Promise.all([fetchGame(String(id)), fetchWaitingTags(String(id))]);
      if (!live) return;
      if (!r.game) {
        setLoadError(r.error ?? 'This game is not on TapTurf any more.');
        return;
      }
      setGame(r.game);
      setWaiting(tags);
      const first = draftOf(r.game);
      setD(first);
      setStart0(first);
    })();
    return () => {
      live = false;
    };
  }, [id]);

  // Turfs by name, while moving to a TapTurf turf.
  useEffect(() => {
    if (moving !== 'turf') return;
    const q = query;
    const t = setTimeout(async () => setFound(q.trim().length >= 2 ? await searchTurfs(q) : []), 300);
    return () => clearTimeout(t);
  }, [query, moving]);

  // Players to tag, a moment after the last key.
  useEffect(() => {
    const q = tagQuery;
    const t = setTimeout(async () => setHits(q.trim().replace(/^@/, '').length >= 2 ? await searchPlayers(q) : []), 300);
    return () => clearTimeout(t);
  }, [tagQuery]);

  const dirty = !!d && !!start0 && (JSON.stringify(d) !== JSON.stringify(start0) || !!move);
  usePreventRemove(dirty && !done && !saving && !leaving, ({ repeat }) => {
    const leave = () => {
      setLeaving(true);
      repeat();
    };
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.('Leave without saving?\n\nYour changes to this game are not saved.')) leave();
      return;
    }
    Alert.alert('Leave without saving?', 'Your changes to this game are not saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: leave },
    ]);
  });

  const days = useMemo(() => {
    const list = Array.from({ length: 14 }, (_, i) => addDaysIST(today, i));
    return d && !list.includes(d.date) && d.date >= today ? [d.date, ...list] : list;
  }, [today, d]);

  if (loadError) return <Notice title="Could not open this game" body={loadError} />;
  if (!game || !d || !start0) return <Loading />;

  const set = (p: Partial<Draft>) => setD({ ...d, ...p });
  const clockNow = gameClock(game.date, game.start_time, game.end_time, now);
  const closed = game.status === 'cancelled' || game.status === 'completed' || !!clockNow?.live || !!clockNow?.over;

  // Who is in: the host and joined players are current_players less the confirmed people the row counts.
  const tagged = Math.max(0, Number(game.confirmed_tagged) || 0);
  const joined = Math.max(1, (game.current_players ?? 1) - start0.names.length - start0.extra - tagged);
  const stillWaiting = waiting.filter((t) => !d.untag.includes(t.id));
  const total = joined + d.names.length + d.extra + d.tags.length + Math.max(stillWaiting.length, tagged - d.untag.length);
  const room = Math.max(0, d.max - total);
  const minMax = Math.max(2, total);

  const times = d.date === today ? TIMES.filter((t) => t >= addMinutes(nowIST(), 30) || t === start0.start) : TIMES;
  const startOk = times.includes(d.start) || (d.date === start0.date && d.start === start0.start);
  const end = addMinutes(d.start, d.duration);
  const priceNum = d.price.trim() === '' ? 0 : Number(d.price);
  const priceOk = Number.isFinite(priceNum) && priceNum >= 0 && priceNum <= MAX_PRICE && Math.round(priceNum * 100) === priceNum * 100;
  const venueOk = venue.name.trim().length >= 2 && venue.address.trim().length >= 5 && venue.city.trim().length >= 2;
  const where = game.turf?.name ?? game.venue_name ?? 'Venue to be confirmed';

  const problem = !startOk
    ? 'Pick a start time that is still ahead.'
    : !priceOk
      ? `Price must be ₹0 to ₹${MAX_PRICE.toLocaleString('en-IN')}.`
      : total > d.max
        ? 'More people than spots. Raise the players or take someone off.'
        : moving === 'venue' && !move
          ? 'Finish the new venue (name, address, city) or keep the current one.'
          : moving === 'turf' && !move
            ? 'Pick the new turf or keep the current one.'
            : null;

  const save = async () => {
    if (problem) return setError(problem);
    const changes: GameChanges = {
      date: d.date,
      start_time: d.start,
      end_time: end,
      max_players: d.max,
      price_per_player: priceNum,
      skill_level: d.skill,
      turf_booked: d.booked,
      ...moveFields(move),
      // Only what changed of the confirmed people goes, as on the website.
      ...(JSON.stringify(d.names) !== JSON.stringify(start0.names) ? { confirmed_names: d.names } : {}),
      ...(d.extra !== start0.extra ? { confirmed_extra: d.extra } : {}),
      ...(d.tags.length ? { confirmed_tags: d.tags.map((t) => t.u) } : {}),
      ...(d.untag.length ? { confirmed_untag: d.untag } : {}),
    };
    setSaving(true);
    setError(null);
    const r = await saveGameEdit(game.id, changes);
    setSaving(false);
    if (!r.ok) {
      haptic.error();
      setError(r.error);
      return;
    }
    haptic.success();
    setDone(true);
    await new Promise((ok) => setTimeout(ok, 0));
    router.back();
    const told = r.notified ? `${r.notified} ${r.notified === 1 ? 'person was' : 'people were'} told.` : 'Nobody else to tell yet.';
    setTimeout(() => (Platform.OS === 'web' ? globalThis.alert?.(`Game saved. ${told}`) : Alert.alert('Game saved', told)), 300);
  };

  const remove = async () => {
    setRemoving(true);
    setRemoveNote(null);
    const c = await checkRemoval(game.id);
    if (!c.ok) {
      setRemoving(false);
      return setRemoveNote(c.error);
    }
    if (!c.removal.can) {
      setRemoving(false);
      return setRemoveNote(REMOVE_BLOCKED);
    }
    const body = c.removal.state === 'upcoming' ? `It is called off first. ${toldLine(c.removal)} Then it leaves TapTurf.` : 'It leaves TapTurf. Nobody is told.';
    if (!(await confirm('Delete this game?', body, 'Delete game'))) {
      setRemoving(false);
      return;
    }
    const r = await deleteGame(game.id);
    setRemoving(false);
    if (!r.ok) return setRemoveNote(r.error);
    haptic.success();
    setDone(true);
    await new Promise((ok) => setTimeout(ok, 0));
    router.dismissTo('/games');
    const line = r.told > 0 ? `${r.told} ${r.told === 1 ? 'person was' : 'people were'} told it's off.` : '';
    setTimeout(() => (Platform.OS === 'web' ? globalThis.alert?.(`Game deleted. ${line}`) : Alert.alert('Game deleted', line || undefined)), 300);
  };

  const addName = () => {
    const p = nameProblem(name);
    if (p) return setNameError(p);
    if (room <= 0) return setNameError('That fills the game. Raise players to add more.');
    if (d.names.length >= NAMES_MAX) return setNameError(`At most ${NAMES_MAX} names.`);
    set({ names: [...d.names, cleanName(name)] });
    setName('');
    setNameError(null);
  };
  const taken = new Set([...d.tags.map((t) => t.u), ...stillWaiting.map((t) => t.u).filter(Boolean)]);
  const pickTag = (h: PlayerHit) => {
    if (room <= 0) return setNameError('That fills the game. Raise players to add more.');
    if (d.tags.length + stillWaiting.length >= TAGS_MAX) return setNameError(`At most ${TAGS_MAX} tagged players.`);
    set({ tags: [...d.tags, h] });
    setTagQuery('');
    setHits([]);
  };

  const chip = (on: boolean) => [styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }];
  const chipText = (on: boolean) => ({ color: on ? '#fff' : theme.text });

  if (!session) return <Notice title="Sign in to edit" body="Only the host, signed in, can edit a game." />;

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic">
      <ThemedText type="small" themeColor="textSecondary">
        Everyone in the game and anyone waiting is told what changed. To add news, post an update on the game page instead.
      </ThemedText>

      {closed ? (
        <Notice title="This game can't be changed" body={game.status === 'cancelled' ? 'It was called off.' : 'It has started or is over.'} />
      ) : (
        <>
          <Section title="Day">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {days.map((x) => (
                <Pressable key={x} onPress={() => set({ date: x })} accessibilityRole="radio" accessibilityState={{ selected: x === d.date }} style={chip(x === d.date)}>
                  <ThemedText type="smallBold" style={chipText(x === d.date)}>
                    {dayLabel(x, today)}
                  </ThemedText>
                </Pressable>
              ))}
            </ScrollView>
          </Section>

          <Section title="Start time" sub={`${clock(d.start)} to ${clock(end)}`}>
            <ScrollView ref={timeRow} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {times.map((t) => (
                <Pressable
                  key={t}
                  onLayout={(e) => {
                    if (!scrolled && t === d.start) {
                      setScrolled(true);
                      timeRow.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 120), animated: false });
                    }
                  }}
                  onPress={() => set({ start: t })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: t === d.start }}
                  style={chip(t === d.start)}>
                  <ThemedText type="smallBold" style={chipText(t === d.start)}>
                    {clock(t)}
                  </ThemedText>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.wrap}>
              {[...new Set([...DURATIONS, start0.duration])]
                .sort((a, b) => a - b)
                .map((m) => (
                  <Pressable key={m} onPress={() => set({ duration: m })} accessibilityRole="radio" accessibilityState={{ selected: m === d.duration }} style={chip(m === d.duration)}>
                    <ThemedText type="smallBold" style={chipText(m === d.duration)}>
                      {m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m === 60 ? '1 hour' : `${m / 60} hours`}
                    </ThemedText>
                  </Pressable>
                ))}
            </View>
          </Section>

          <Section title="Players and price">
            <Stepper label={`Players in all (${total} in now)`} value={d.max} min={minMax} max={MAX_PLAYERS} onChange={(v) => set({ max: v ?? minMax })} />
            <View style={styles.wrap}>
              {PRICES.map((v) => {
                const on = d.price === String(v) || (v === 0 && d.price === '');
                return (
                  <Pressable key={v} onPress={() => set({ price: v ? String(v) : '' })} accessibilityRole="radio" accessibilityState={{ selected: on }} style={chip(on)}>
                    <ThemedText type="smallBold" style={chipText(on)}>
                      {v ? `₹${v}` : 'Free'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            <TextField label="Or type an amount (₹)" value={d.price} onChangeText={(v) => set({ price: v.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" maxLength={8} />
            <ThemedText type="smallBold">Level</ThemedText>
            <Segmented options={SKILLS} value={d.skill} onChange={(v) => set({ skill: v })} />
            <SwitchRow label="The turf is already booked" value={d.booked} onChange={(v) => set({ booked: v })} />
          </Section>

          <Section title="Where" sub={move ? `Moving to ${'turf' in move ? move.turf.name : move.venue.name}` : where}>
            {moving ? (
              <>
                <Segmented
                  options={[
                    { value: 'turf', label: 'TapTurf turf' },
                    { value: 'venue', label: 'Other ground' },
                  ]}
                  value={moving}
                  onChange={(v) => {
                    setMoving(v);
                    setMove(null);
                  }}
                />
                {moving === 'turf' ? (
                  <>
                    <TextField label="Search turfs" placeholder="Turf name or area" value={query} onChangeText={setQuery} autoCorrect={false} />
                    {found.map((t) => {
                      const on = !!move && 'turf' in move && move.turf.id === t.id;
                      return (
                        <Pressable
                          key={t.id}
                          onPress={() => {
                            setMove({ turf: t });
                            // A booking was for the old turf (the website sets it to not booked on a move).
                            set({ booked: false });
                          }}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: on }}
                          style={[styles.row, { borderColor: on ? theme.primary : theme.border, backgroundColor: theme.backgroundElement }]}>
                          <Icon name="venue" size={18} color={theme.text} />
                          <View style={styles.flex}>
                            <ThemedText type="smallBold">{t.name}</ThemedText>
                            <ThemedText type="small" themeColor="textSecondary">
                              {[t.area, t.city].filter(Boolean).join(', ')}
                            </ThemedText>
                          </View>
                          {on ? <Icon name="check" size={18} color={theme.link} /> : null}
                        </Pressable>
                      );
                    })}
                  </>
                ) : (
                  <>
                    <TextField label="Ground name" value={venue.name} onChangeText={(v) => setVenue({ ...venue, name: v })} maxLength={80} />
                    <TextField label="Address" value={venue.address} onChangeText={(v) => setVenue({ ...venue, address: v })} maxLength={200} />
                    <TextField label="Area (optional)" value={venue.area} onChangeText={(v) => setVenue({ ...venue, area: v })} maxLength={60} />
                    <View style={styles.wrap}>
                      {CITIES.slice(0, 8).map((c) => {
                        const on = venue.city.trim().toLowerCase() === c.label.toLowerCase();
                        return (
                          <Pressable key={c.id} onPress={() => setVenue({ ...venue, city: c.label })} style={chip(on)}>
                            <ThemedText type="smallBold" style={chipText(on)}>
                              {c.label}
                            </ThemedText>
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextField label="Or type the city" value={venue.city} onChangeText={(v) => setVenue({ ...venue, city: v })} maxLength={60} />
                    <Button
                      label="Use this ground"
                      variant="secondary"
                      disabled={!venueOk}
                      onPress={() => {
                        setMove({ venue });
                        set({ booked: false });
                      }}
                    />
                  </>
                )}
                <Button
                  label="Keep the current venue"
                  variant="secondary"
                  onPress={() => {
                    setMoving(null);
                    setMove(null);
                    set({ booked: start0.booked });
                  }}
                />
              </>
            ) : (
              <Button label="Move to another venue" variant="secondary" onPress={() => setMoving('turf')} />
            )}
          </Section>

          <Section title="Already confirmed" sub="Friends who are in already. They take spots, so players see how many are really left. Names show on the game page.">
            <View style={styles.wrap}>
              {d.names.map((n, i) => (
                <Pressable
                  key={`${n}-${i}`}
                  onPress={() => set({ names: d.names.filter((_, j) => j !== i) })}
                  accessibilityLabel={`Remove ${n}`}
                  style={[styles.person, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
                  <ThemedText type="smallBold">{n}</ThemedText>
                  <Icon name="close" size={14} color={theme.textSecondary} />
                </Pressable>
              ))}
              {stillWaiting.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => set({ untag: [...d.untag, t.id] })}
                  accessibilityLabel={`Untag ${t.name}`}
                  style={[styles.person, { borderColor: theme.accent, backgroundColor: theme.backgroundElement }]}>
                  <ThemedText type="smallBold">{t.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    tagged
                  </ThemedText>
                  <Icon name="close" size={14} color={theme.textSecondary} />
                </Pressable>
              ))}
              {d.tags.map((t) => (
                <Pressable
                  key={t.u}
                  onPress={() => set({ tags: d.tags.filter((x) => x.u !== t.u) })}
                  accessibilityLabel={`Remove ${t.name}`}
                  style={[styles.person, { borderColor: theme.accent, backgroundColor: theme.backgroundElement }]}>
                  <ThemedText type="smallBold">{t.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {`@${t.u} · new`}
                  </ThemedText>
                  <Icon name="close" size={14} color={theme.textSecondary} />
                </Pressable>
              ))}
            </View>
            {d.untag.length ? (
              <Pressable onPress={() => set({ untag: [] })} hitSlop={8}>
                <ThemedText type="small" style={{ color: theme.link }}>{`${d.untag.length} untagged on save. Undo`}</ThemedText>
              </Pressable>
            ) : null}
            <View style={styles.nameRow}>
              <View style={styles.flex}>
                <TextField label="Friend's name" value={name} onChangeText={(v) => (setName(v), setNameError(null))} maxLength={30} onSubmitEditing={addName} returnKeyType="done" />
              </View>
              <View style={styles.addBtn}>
                <Button label="Add" variant="secondary" onPress={addName} disabled={!name.trim()} />
              </View>
            </View>
            <TextField
              label="Or tag a TapTurf player"
              placeholder="Name or @username"
              value={tagQuery}
              onChangeText={setTagQuery}
              autoCapitalize="none"
              autoCorrect={false}
              hint="They get a notification and can take themselves off."
            />
            {hits
              .filter((h) => !taken.has(h.u))
              .map((h) => (
                <Pressable key={h.u} onPress={() => pickTag(h)} style={[styles.row, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
                  <Icon name="user" size={18} color={theme.text} />
                  <View style={styles.flex}>
                    <ThemedText type="smallBold">{h.name}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">{`@${h.u}`}</ThemedText>
                  </View>
                  <ThemedText type="smallBold" style={{ color: theme.link }}>
                    Tag
                  </ThemedText>
                </Pressable>
              ))}
            {nameError ? (
              <ThemedText type="small" style={{ color: theme.danger }}>
                {nameError}
              </ThemedText>
            ) : null}
            <Stepper label="More without names" value={d.extra} min={0} max={Math.min(EXTRA_MAX, d.extra + room)} onChange={(v) => set({ extra: v ?? 0 })} />
            <ThemedText type="small" themeColor="textSecondary">
              {room > 0 ? `${room} ${room === 1 ? 'spot' : 'spots'} left after these.` : 'The game is full with these.'}
            </ThemedText>
          </Section>

          {error ? (
            <ThemedText type="small" style={{ color: theme.danger }}>
              {error}
            </ThemedText>
          ) : null}
          <Button label={dirty ? 'Save changes' : 'No changes yet'} onPress={() => void save()} loading={saving} disabled={!dirty || saving} />
        </>
      )}

      <Card>
        <ThemedText type="smallBold">Delete game</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          A game not started yet is called off first, and everyone in it is told. Then it leaves TapTurf. A game played with other people stays, because it counts on their Passports.
        </ThemedText>
        <Button label="Delete game" variant="danger" onPress={() => void remove()} loading={removing} disabled={removing || saving} />
        {removeNote ? (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {removeNote}
          </ThemedText>
        ) : null}
      </Card>
    </ScrollView>
  );
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <ThemedText accessibilityRole="header" style={[styles.h, { color: theme.heading }]}>
        {title}
      </ThemedText>
      {sub ? (
        <ThemedText type="small" themeColor="textSecondary">
          {sub}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.six * 2 },
  section: { gap: Spacing.two },
  h: { ...Type.section },
  chips: { gap: Spacing.two, paddingVertical: 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: 1, borderRadius: 14, padding: Spacing.two, minHeight: 52 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 12, minHeight: 40 },
  nameRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  addBtn: { width: 90, paddingBottom: 2 },
  flex: { flex: 1 },
});
