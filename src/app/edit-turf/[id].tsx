import { router, Stack, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Sheet } from '@/components/filter-bar';
import { SwitchRow } from '@/components/inputs';
import { Loading, Notice } from '@/components/notice';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { fetchDashboard, readRoof, setRoof, updateTurf, type OwnerTurf, type Roof } from '@/lib/owner';
import { numberInput, numberKind, numberPatch, saveMessage, shownCallNumber, type NumberField, type SaveError } from '@/shared/my/numbers';

/**
 * Edit your page, in the app: the website's editor (myTapturf, components/my/EditListing.tsx) with the same fields, the
 * same rules and the same database functions (owner_update_turf, owner_set_roof). Only what changed is sent; the
 * database checks the sign-in may manage the turf, and every value, and says no with a reason the owner is shown.
 * Photos have their own screen (turf-photos/[id]); free slots are the Calendar tab.
 */

type Flag = 'has_floodlights' | 'is_covered' | 'parking_available' | 'washroom_available' | 'changing_room_available' | 'has_cafeteria' | 'has_drinking_water' | 'equipment_provided';
type PriceKey = 'morning_price' | 'afternoon_price' | 'evening_price' | 'weekend_morning_price' | 'weekend_afternoon_price' | 'weekend_evening_price';

const FLAGS: [Flag, string][] = [
  ['has_floodlights', 'Floodlights'],
  ['is_covered', 'Covered / indoor'],
  ['parking_available', 'Parking'],
  ['washroom_available', 'Washroom'],
  ['changing_room_available', 'Changing room'],
  ['has_drinking_water', 'Drinking water'],
  ['has_cafeteria', 'Cafe or snacks'],
  ['equipment_provided', 'Equipment provided'],
];
const SLOTS: [string, PriceKey, PriceKey][] = [
  ['Morning', 'morning_price', 'weekend_morning_price'],
  ['Afternoon', 'afternoon_price', 'weekend_afternoon_price'],
  ['Evening', 'evening_price', 'weekend_evening_price'],
];
const ROOFS: [Roof | null, string][] = [
  ['covered', 'Covered'],
  ['partly', 'Partly'],
  ['open', 'Open air'],
  [null, 'Not sure'],
];
const FORMATS = ['5-a-side', '6-a-side', '7-a-side', '8-a-side', '9-a-side', '11-a-side', 'box cricket', 'cricket nets', 'pickleball', 'badminton'];
const SURFACES = ['', 'artificial grass', 'natural grass', 'cement', 'wooden', 'synthetic', 'clay'];
/** Every half hour; the database takes HH:MM from 00:00 to 23:59. */
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

type Form = {
  prices: Record<PriceKey, string>;
  start_time: string;
  end_time: string;
  is_24x7: boolean;
  closed_days: string;
  flags: Record<Flag, boolean | null>;
  formats: string[];
  number_of_grounds: string;
  surface_type: string;
  description: string;
  whatsapp_phone: string;
  /** Undefined on an older database, which can't save it. */
  owner_phone?: string;
};

function fromTurf(t: OwnerTurf): Form {
  const p = (n: number | null) => (n != null && n > 0 ? String(n) : '');
  return {
    prices: {
      morning_price: p(t.morning_price),
      afternoon_price: p(t.afternoon_price),
      evening_price: p(t.evening_price),
      weekend_morning_price: p(t.weekend_morning_price),
      weekend_afternoon_price: p(t.weekend_afternoon_price),
      weekend_evening_price: p(t.weekend_evening_price),
    },
    start_time: t.start_time?.slice(0, 5) ?? '',
    end_time: t.end_time?.slice(0, 5) ?? '',
    is_24x7: t.is_24x7 === true,
    closed_days: t.closed_days ?? '',
    flags: Object.fromEntries(FLAGS.map(([k]) => [k, t[k] ?? null])) as Record<Flag, boolean | null>,
    formats: t.formats ?? [],
    number_of_grounds: t.number_of_grounds ? String(t.number_of_grounds) : '',
    surface_type: t.surface_type ?? '',
    description: t.description ?? '',
    whatsapp_phone: numberInput(t.whatsapp_phone),
    ...('owner_phone' in t
      ? { owner_phone: numberInput(shownCallNumber({ owner_phone: t.owner_phone ?? null, contact_phone: t.contact_phone ?? null, landline_phone: t.landline_phone ?? null, whatsapp_phone: t.whatsapp_phone })) }
      : {}),
  };
}

/** Only what changed, in the shape owner_update_turf takes (the numbers: numberPatch). */
function diff(a: Form, b: Form): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(b.prices) as PriceKey[]) if (a.prices[k] !== b.prices[k]) out[k] = b.prices[k];
  for (const k of ['start_time', 'end_time', 'closed_days', 'number_of_grounds', 'surface_type', 'description'] as const) if (a[k] !== b[k]) out[k] = b[k];
  if (a.is_24x7 !== b.is_24x7) out.is_24x7 = b.is_24x7;
  for (const [k] of FLAGS) if (a.flags[k] !== b.flags[k]) out[k] = b.flags[k];
  if (a.formats.join('|') !== b.formats.join('|')) out.formats = b.formats;
  return out;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const clock = (t: string) => {
  if (!t) return 'Not set';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h >= 12 ? 'PM' : 'AM'}`;
};

export default function EditTurfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [turf, setTurf] = useState<OwnerTurf | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetchDashboard(id, 7);
      if ('error' in r) setError(r.error === 'forbidden' ? 'Only this turf’s approved owner can edit its page.' : 'Could not load this turf.');
      else {
        setTurf(r.turf);
        setError(null);
      }
    } catch {
      setError('No connection. Check your internet and try again.');
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  if (error)
    return (
      <View style={styles.pad}>
        <Stack.Screen options={{ title: 'Edit your page' }} />
        <Notice title="Can't edit here" body={error} onRetry={() => void load()} />
      </View>
    );
  if (!turf)
    return (
      <View style={styles.pad}>
        <Stack.Screen options={{ title: 'Edit your page' }} />
        <Loading kind="page" />
      </View>
    );
  return (
    <Editor
      key={JSON.stringify(turf)}
      turf={turf}
      saved={saved}
      onSaved={async () => {
        // Set first: the editor is drawn afresh from what the database now holds, and opens on "Saved".
        setSaved(true);
        await load();
      }}
      onEdit={() => setSaved(false)}
    />
  );
}

function Editor({ turf, saved, onSaved, onEdit }: { turf: OwnerTurf; saved: boolean; onSaved: () => Promise<void>; onEdit: () => void }) {
  const theme = useTheme();
  const base = useMemo(() => fromTurf(turf), [turf]);
  const [f, setF] = useState<Form>(base);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>(saved ? 'saved' : 'idle');
  const [msg, setMsg] = useState('');
  const [refused, setRefused] = useState<SaveError | null>(null);
  const [roofBase, setRoofBase] = useState<Roof | null | undefined>(undefined);
  const [roof, setRoofPick] = useState<Roof | null>(null);
  const [picking, setPicking] = useState<'start_time' | 'end_time' | null>(null);
  const covered = turf.is_covered;

  useEffect(() => {
    let alive = true;
    void readRoof(turf.id).then((r) => {
      if (!alive || !r) return;
      const shown = r.roof ?? (covered === true ? 'covered' : null);
      setRoofBase(shown);
      setRoofPick(shown);
    });
    return () => {
      alive = false;
    };
  }, [turf.id, covered]);

  const roofOn = roofBase !== undefined;
  const roofDirty = roofOn && roof !== roofBase;
  const flags = roofOn ? FLAGS.filter(([k]) => k !== 'is_covered') : FLAGS;
  const rest = diff(base, f);
  if (roofOn) delete rest.is_covered;
  const numbers = numberPatch(base, f);
  const typedNumbers = (['owner_phone', 'whatsapp_phone'] as const).filter((k) => f[k] !== undefined && f[k] !== base[k]);
  const count = Object.keys(rest).length + (numbers.error ? typedNumbers.length : Object.keys(numbers.patch).length) + (roofDirty ? 1 : 0);
  const dirty = count > 0;

  // Leaving with changes not saved asks first.
  // The guard must be off before the blocked back is repeated, or it blocks it again.
  const [leaving, setLeaving] = useState(false);
  usePreventRemove(dirty && state !== 'saving' && !leaving, ({ repeat }) => {
    Alert.alert('Leave without saving?', `You have ${count} unsaved ${count === 1 ? 'change' : 'changes'}.`, [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  const fail = (r: SaveError) => {
    haptic.error();
    setState('error');
    setRefused(r);
    setMsg(saveMessage(r));
  };

  const save = async () => {
    if (numbers.error) return fail(numbers.error);
    setState('saving');
    const patch = { ...rest, ...numbers.patch };
    if (Object.keys(patch).length > 0 || !roofDirty) {
      const r = await updateTurf(turf.id, patch);
      if (!r.ok) {
        if (r.error === 'network') {
          haptic.error();
          setState('error');
          setRefused(null);
          return setMsg('Couldn’t save. Check your connection and try again.');
        }
        return fail({ error: r.error, field: r.field });
      }
    }
    if (roofDirty) {
      const r = await setRoof(turf.id, roof);
      if (!r.ok) return fail({ error: r.error, field: r.field });
      setRoofBase(roof);
    }
    haptic.success();
    setRefused(null);
    await onSaved();
    // Normally the editor is drawn afresh from the saved values (and opens on "Saved"); this covers a save that changed nothing.
    setState('saved');
  };

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    onEdit();
    setF((x) => ({ ...x, [k]: v }));
    setState('idle');
    setRefused(null);
  };
  const undo = () => {
    haptic.tap();
    if (refused?.error === 'held' && badField) setF((x) => ({ ...x, whatsapp_phone: base.whatsapp_phone, owner_phone: base.owner_phone }));
    else {
      setF(base);
      if (roofBase !== undefined) setRoofPick(roofBase);
    }
    setState('idle');
    setRefused(null);
  };
  const badField: NumberField | null = refused && (refused.error === 'bad_value' || refused.error === 'held') && (refused.field === 'owner_phone' || refused.field === 'whatsapp_phone') ? refused.field : null;
  const callKind = f.owner_phone !== undefined ? numberKind(f.owner_phone) : null;
  const input = [styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.backgroundElement }];
  const bad = { borderColor: '#E5484D' };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: 'Edit your page' }} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View>
            <ThemedText type="subtitle" numberOfLines={2}>
              {turf.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              What you save shows on your TapTurf page, in the app at once and on tapturf.in within a minute.
            </ThemedText>
          </View>

          <Group title="Prices per hour" hint="Leave blank if you don't want to show a price.">
            {turf.has_listed_bands && !turf.price_owner_confirmed ? (
              <ThemedText type="small" style={[styles.callout, { backgroundColor: theme.backgroundSelected }]}>
                Your page shows prices from your online booking listing. Once you save your own prices here, yours show instead.
              </ThemedText>
            ) : null}
            <View style={styles.priceHead}>
              <View style={styles.priceLabel} />
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.priceCol}>
                Weekday ₹
              </ThemedText>
              <ThemedText type="smallBold" themeColor="textSecondary" style={styles.priceCol}>
                Weekend ₹
              </ThemedText>
            </View>
            {SLOTS.map(([label, wd, we]) => (
              <View key={label} style={styles.priceRow}>
                <ThemedText style={styles.priceLabel}>{label}</ThemedText>
                {[wd, we].map((k) => (
                  <TextInput
                    key={k}
                    keyboardType="number-pad"
                    value={f.prices[k]}
                    onChangeText={(v) => set('prices', { ...f.prices, [k]: v.split('.')[0].replace(/\D/g, '').slice(0, 6) })}
                    placeholder="–"
                    placeholderTextColor={theme.textSecondary}
                    accessibilityLabel={`${label} ${k.startsWith('weekend') ? 'weekend' : 'weekday'} price`}
                    style={[...input, styles.priceCol]}
                  />
                ))}
              </View>
            ))}
          </Group>

          <Group title="Opening hours">
            <SwitchRow label="Open 24 hours" value={f.is_24x7} onChange={(v) => set('is_24x7', v)} />
            {!f.is_24x7 ? (
              <View style={styles.twoCol}>
                {(['start_time', 'end_time'] as const).map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => setPicking(k)}
                    style={[...input, styles.flex, styles.pick]}
                    accessibilityRole="button"
                    accessibilityLabel={`${k === 'start_time' ? 'Opens' : 'Closes'}: ${clock(f[k])}`}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {k === 'start_time' ? 'Opens' : 'Closes'}
                    </ThemedText>
                    <ThemedText type="smallBold">{clock(f[k])}</ThemedText>
                  </Pressable>
                ))}
              </View>
            ) : null}
            <Label text="Closed on (optional)" />
            <TextInput value={f.closed_days} onChangeText={(v) => set('closed_days', v)} maxLength={60} placeholder="e.g. Monday" placeholderTextColor={theme.textSecondary} style={input} accessibilityLabel="Closed on" />
          </Group>

          <Group title="Facilities" hint="Answer what you're sure of; leave the rest on Not sure.">
            {roofOn ? (
              <View style={styles.gap}>
                <ThemedText>Roof over the ground</ThemedText>
                <Choice
                  options={ROOFS}
                  value={roof}
                  onPick={(v) => {
                    haptic.select();
                    setRoofPick(v);
                    setState('idle');
                    setRefused(null);
                  }}
                  label="Roof over the ground"
                />
                {roof === null && roofBase === null && covered === false ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    Your listing says not covered. Is it partly covered or open air?
                  </ThemedText>
                ) : null}
              </View>
            ) : null}
            {flags.map(([k, label]) => (
              <View key={k} style={styles.flagRow}>
                <ThemedText style={styles.grow}>{label}</ThemedText>
                <Choice
                  options={[
                    [true, 'Yes'],
                    [false, 'No'],
                    [null, 'Not sure'],
                  ]}
                  value={f.flags[k]}
                  onPick={(v) => {
                    haptic.select();
                    set('flags', { ...f.flags, [k]: v });
                  }}
                  label={label}
                  compact
                />
              </View>
            ))}
          </Group>

          <Group title="About the ground">
            <Label text="Formats" />
            <View style={styles.chips}>
              {FORMATS.map((x) => {
                const on = f.formats.includes(x);
                return (
                  <Pressable
                    key={x}
                    onPress={() => {
                      haptic.select();
                      set('formats', on ? f.formats.filter((y) => y !== x) : [...f.formats, x]);
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }]}>
                    <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: 600 }}>
                      {cap(x)}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            <Label text="Number of grounds" />
            <TextInput
              keyboardType="number-pad"
              value={f.number_of_grounds}
              onChangeText={(v) => set('number_of_grounds', v.replace(/\D/g, '').slice(0, 2))}
              style={[...input, styles.short]}
              accessibilityLabel="Number of grounds"
            />
            <Label text="Surface" />
            <View style={styles.chips}>
              {[...SURFACES, ...(f.surface_type && !SURFACES.includes(f.surface_type) ? [f.surface_type] : [])].map((x) => {
                const on = f.surface_type === x;
                return (
                  <Pressable
                    key={x || 'none'}
                    onPress={() => {
                      haptic.select();
                      set('surface_type', x);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    style={[styles.chip, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }]}>
                    <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: 600 }}>
                      {x ? cap(x) : 'Not set'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
            <Label text="Description" />
            <TextInput
              value={f.description}
              onChangeText={(v) => set('description', v)}
              maxLength={1500}
              multiline
              placeholder="What makes your turf good to play at: size, surface, lights, parking, what's nearby."
              placeholderTextColor={theme.textSecondary}
              style={[...input, styles.area]}
              accessibilityLabel="Description"
            />
            <ThemedText type="small" themeColor="textSecondary">{`${f.description.length}/1500`}</ThemedText>
          </Group>

          <Group title="Your numbers" hint="Players tap these on your TapTurf page to call or WhatsApp you.">
            {f.owner_phone !== undefined ? (
              <>
                <Label text="Call number" />
                <View style={styles.phoneRow}>
                  <ThemedText themeColor="textSecondary">+91</ThemedText>
                  <TextInput
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    value={f.owner_phone}
                    onChangeText={(v) => set('owner_phone', v.replace(/[^\d +()-]/g, '').slice(0, 20))}
                    placeholder="Mobile or landline"
                    placeholderTextColor={theme.textSecondary}
                    style={[...input, styles.grow, badField === 'owner_phone' && bad]}
                    accessibilityLabel="Call number"
                  />
                </View>
                <ThemedText type="small" themeColor="textSecondary">
                  {callKind === 'landline' ? 'Landline: players can call it, but not WhatsApp it.' : 'A mobile, or a landline with its STD code in front (like 0253 for Nashik).'}
                </ThemedText>
              </>
            ) : null}
            <Label text="WhatsApp number" />
            <View style={styles.phoneRow}>
              <ThemedText themeColor="textSecondary">+91</ThemedText>
              <TextInput
                keyboardType="phone-pad"
                value={f.whatsapp_phone}
                onChangeText={(v) => set('whatsapp_phone', v.replace(/\D/g, '').slice(-10))}
                placeholder="10-digit mobile"
                placeholderTextColor={theme.textSecondary}
                style={[...input, styles.grow, badField === 'whatsapp_phone' && bad]}
                accessibilityLabel="WhatsApp number"
              />
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              Leave blank to use your call number, if it’s a mobile.
            </ThemedText>
          </Group>

          <Group title="Photos" hint="Add photos, pick the cover and remove the ones you added.">
            <Button label="Manage photos" variant="secondary" onPress={() => router.push({ pathname: '/turf-photos/[id]', params: { id: turf.id } })} />
          </Group>
          <Group title="Free slots" hint="Mark booked hours on the Calendar tab. Players see the free ones on your page.">
            <Button label="Open the calendar" variant="secondary" onPress={() => router.navigate('/schedule')} />
          </Group>
        </View>
      </ScrollView>

      {dirty || state !== 'idle' ? (
        <SafeAreaView edges={['bottom']} style={[styles.bar, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
          <ThemedText type="small" style={[styles.barText, state === 'error' && { color: '#E5484D' }, state === 'saved' && { color: theme.primary, fontWeight: 700 }]} accessibilityLiveRegion="polite">
            {state === 'saved' ? '✓ Saved. Live on tapturf.in within a minute.' : state === 'error' ? msg : `${count} unsaved ${count === 1 ? 'change' : 'changes'}`}
          </ThemedText>
          <View style={styles.barButtons}>
            {dirty && state !== 'saving' ? (
              <View style={styles.flex}>
                <Button label={refused?.error === 'held' && badField ? 'Undo number change' : 'Undo'} variant="secondary" onPress={undo} />
              </View>
            ) : null}
            <View style={styles.flex}>
              <Button label="Save" onPress={() => void save()} loading={state === 'saving'} disabled={!dirty} />
            </View>
          </View>
        </SafeAreaView>
      ) : null}

      <Sheet title={picking === 'end_time' ? 'Closes at' : 'Opens at'} open={!!picking} onClose={() => setPicking(null)}>
        <View style={styles.times}>
          {['', ...TIMES].map((t) => {
            const on = !!picking && f[picking] === t;
            return (
              <Pressable
                key={t || 'none'}
                onPress={() => {
                  haptic.select();
                  if (picking) set(picking, t);
                  setPicking(null);
                }}
                accessibilityRole="button"
                style={[styles.time, { backgroundColor: on ? theme.primary : theme.backgroundElement, borderColor: on ? theme.primary : theme.border }]}>
                <ThemedText type="small" style={{ color: on ? '#fff' : theme.text, fontWeight: 600 }}>
                  {t ? clock(t) : 'Not set'}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.group, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <ThemedText type="smallBold" style={styles.groupTitle}>
        {title}
      </ThemedText>
      {hint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      ) : null}
      <View style={styles.gap}>{children}</View>
    </View>
  );
}

function Label({ text }: { text: string }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.label}>
      {text}
    </ThemedText>
  );
}

function Choice<T>({ options, value, onPick, label, compact }: { options: [T, string][]; value: T; onPick: (v: T) => void; label: string; compact?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.choice, { backgroundColor: theme.backgroundSelected }]} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map(([v, t]) => {
        const on = value === v;
        return (
          <Pressable
            key={t}
            onPress={() => onPick(v)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${label}: ${t}`}
            style={[styles.choiceItem, compact ? { width: 20 + t.length * 8 } : styles.even, on && { backgroundColor: theme.background }]}>
            <ThemedText type="small" numberOfLines={1} style={{ fontWeight: on ? 700 : 500 }}>
              {t}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { flex: 1, padding: Spacing.three },
  scroll: { paddingBottom: 160 },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', padding: Spacing.three, gap: Spacing.three },
  group: { borderWidth: 1, borderRadius: 20, padding: Spacing.three, gap: 4 },
  groupTitle: { fontSize: 16 },
  gap: { gap: Spacing.two, marginTop: Spacing.two },
  label: { marginTop: Spacing.two },
  callout: { borderRadius: 12, padding: Spacing.two },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 44 },
  priceHead: { flexDirection: 'row', gap: Spacing.two },
  priceRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  priceLabel: { width: 84 },
  priceCol: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  twoCol: { flexDirection: 'row', gap: Spacing.two },
  pick: { justifyContent: 'center', gap: 2 },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  choice: { flexDirection: 'row', borderRadius: Radius.pill, padding: 2, flexShrink: 0 },
  even: { flex: 1 },
  choiceItem: { minHeight: 40, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
  short: { width: 90 },
  area: { minHeight: 120, textAlignVertical: 'top' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, paddingTop: Spacing.two, gap: Spacing.two },
  barText: { textAlign: 'center' },
  barButtons: { flexDirection: 'row', gap: Spacing.two, paddingBottom: Spacing.two },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, paddingBottom: Spacing.three },
  time: { borderWidth: 1, borderRadius: Radius.pill, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', minWidth: 84, alignItems: 'center' },
});
