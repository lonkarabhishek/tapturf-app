import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Button } from '@/components/button';
import { FilterChip, Sheet } from '@/components/filter-bar';
import { askSignIn } from '@/components/live-panel';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { askPushFor } from '@/lib/push';
import { useSession } from '@/lib/auth';
import { haptic } from '@/lib/haptics';
import { readyAreas, readyCounts, readyMine, readyOff, readySet } from '@/lib/ready';
import { CITIES } from '@/shared/cities';
import {
  READY_BANDS,
  READY_COPY as W,
  READY_LIMITS,
  READY_SPORTS,
  checkDraft,
  countWords,
  indiaDay,
  isOn,
  parseCounts,
  readyLine,
  sportChips,
  whenChoices,
  whenOf,
  type CityCount,
  type Ready,
  type ReadyBand,
  type ReadySport,
  type WhenId,
} from '@/shared/ready/ready';

/**
 * Ready to Play on the Games tab (website: the band on /games, lib/ready/ready.ts for every rule and word). A
 * signed-in player says when they are free; hosts of open games in that city and sport can invite them. Anyone sees
 * the real counts, numbers only. Nothing is shown before the website has the feature (on: false).
 */
const cityLabel = (id: string | null | undefined) => CITIES.find((c) => c.id === id)?.label ?? (id ? id.replace(/-/g, ' ') : '');

export function ReadyToPlay({ cityId }: { cityId: string | null }) {
  const theme = useTheme();
  const session = useSession();
  const [on, setOn] = useState<boolean | null>(null);
  const [counts, setCounts] = useState<CityCount[]>([]);
  const [mine, setMine] = useState<Ready | null>(null);
  const [last, setLast] = useState<Ready | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [today] = useState(() => indiaDay(Date.now()));

  const load = useCallback(async () => {
    const c = await readyCounts();
    if (c) {
      setOn(c.on);
      setCounts(parseCounts(c.cities));
    }
    if (session) {
      const m = await readyMine();
      if (m) {
        setOn((x) => (x === null ? m.on : x && m.on));
        setMine(m.ready && isOn(m.ready, today) ? m.ready : null);
        setLast(m.last ?? m.ready);
      }
    } else setMine(null);
  }, [session, today]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  if (!on) return null;
  const here = cityId ? (counts.find((c) => c.city === cityId) ?? null) : null;
  const total = counts.reduce((n, c) => n + c.n, 0);
  const line = cityId ? countWords(here?.n ?? 0, cityLabel(cityId)) : countWords(total, null, counts.length);
  const chips = cityId ? sportChips(here) : [];
  const nobody = cityId ? !here?.n : total === 0;

  const turnOff = async () => {
    if (await readyOff()) {
      setMine(null);
      setNote(W.offDone);
      haptic.tap();
    } else setNote(W.failed);
  };

  return (
    <View style={[styles.band, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <ThemedText accessibilityRole="header" style={styles.title}>
        {W.title}
      </ThemedText>
      {mine ? (
        <>
          <ThemedText type="smallBold" style={{ color: theme.link }}>
            {W.mine}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {readyLine(mine, today, cityLabel(mine.city))}
          </ThemedText>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button label={W.change} variant="secondary" onPress={() => setOpen(true)} />
            </View>
            <View style={styles.flex}>
              <Button label={W.off} variant="secondary" onPress={() => void turnOff()} />
            </View>
          </View>
        </>
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {nobody ? `${line}. ${W.first}` : line}
          </ThemedText>
          {chips.length ? (
            <ThemedText type="small" themeColor="textSecondary">
              {chips.map((c) => `${c.label} ${c.n}`).join(' · ')}
            </ThemedText>
          ) : !cityId && counts.length ? (
            <ThemedText type="small" themeColor="textSecondary">
              {counts
                .slice(0, 4)
                .map((c) => `${cityLabel(c.city)} ${c.n}`)
                .join(' · ')}
            </ThemedText>
          ) : null}
          <Button label={session ? W.cta : W.signIn} onPress={() => (session ? setOpen(true) : void askSignIn())} />
        </>
      )}
      {note ? (
        <ThemedText type="small" accessibilityLiveRegion="polite" style={{ color: theme.link }}>
          {note}
        </ThemedText>
      ) : null}
      {open ? (
        <ReadySheet
          start={mine ?? last}
          cityId={cityId}
          today={today}
          onClose={() => setOpen(false)}
          onSaved={(r) => {
            setMine(r);
            setLast(r);
            setOpen(false);
            setNote(W.saved);
            void load();
            // Hosts invite ready players: an invitation reaches a phone only with notifications on.
            setTimeout(() => void askPushFor('ready'), 700);
          }}
        />
      ) : null}
    </View>
  );
}

function ReadySheet({ start, cityId, today, onClose, onSaved }: { start: Ready | null; cityId: string | null; today: string; onClose: () => void; onSaved: (r: Ready) => void }) {
  const theme = useTheme();
  const choices = useMemo(() => whenChoices(today), [today]);
  const [city, setCity] = useState<string>(start?.city ?? cityId ?? '');
  const [sports, setSports] = useState<ReadySport[]>(start?.sports ?? []);
  const [areas, setAreas] = useState<string[]>(start?.areas ?? []);
  const [bands, setBands] = useState<ReadyBand[]>(start?.bands ?? []);
  const [when, setWhen] = useState<WhenId>((start && whenOf(start, today)) || 'today');
  const [cityQuery, setCityQuery] = useState('');
  const [areaList, setAreaList] = useState<string[] | null>(null);
  const [areaQuery, setAreaQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!city) return;
    let live = true;
    void readyAreas(city).then((a) => {
      if (!live) return;
      setAreaList(a ?? []);
      setAreas((was) => (a ? was.filter((x) => a.includes(x)) : []));
    });
    return () => {
      live = false;
    };
  }, [city]);

  const pickedWhen = choices.find((c) => c.id === when) ?? choices[0];
  const toggle = <T,>(list: T[], v: T, max: number) => (list.includes(v) ? list.filter((x) => x !== v) : list.length >= max ? list : [...list, v]);
  const cities = CITIES.filter((c) => !cityQuery.trim() || c.label.toLowerCase().includes(cityQuery.trim().toLowerCase())).slice(0, cityQuery.trim() ? 20 : 12);
  const shownAreas = (areaList ?? []).filter((a) => !areaQuery.trim() || a.toLowerCase().includes(areaQuery.trim().toLowerCase()));

  const save = async () => {
    const draft = { city, sports, areas, from: pickedWhen.from, to: pickedWhen.to, bands };
    const bad = checkDraft(draft, today);
    if (bad) return setProblem(W.fieldProblem[bad]);
    setBusy(true);
    setProblem(null);
    const r = await readySet(draft);
    setBusy(false);
    if (r.r === 'ok') {
      haptic.success();
      onSaved(r.ready);
    } else if (r.r === 'bad') setProblem(r.field ? W.fieldProblem[r.field] : W.failed);
    else if (r.r === 'limit') setProblem(W.limit);
    else if (r.r === 'off') setProblem(W.notYet);
    else if (r.r === 'login') void askSignIn();
    else setProblem(W.failed);
  };

  return (
    <Sheet title={W.sheetTitle} open onClose={onClose}>
      <View style={styles.sheet}>
        <ThemedText type="small" themeColor="textSecondary">
          {W.sheetLead}
        </ThemedText>

        <ThemedText type="smallBold">{W.city}</ThemedText>
        {city ? (
          <ThemedText type="small" style={{ color: theme.link }}>
            {cityLabel(city)}
          </ThemedText>
        ) : null}
        <TextInput
          value={cityQuery}
          onChangeText={setCityQuery}
          placeholder="Search cities"
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel="Search cities"
          style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
        />
        <View style={styles.wrap}>
          {cities.map((c) => (
            <FilterChip key={c.id} label={c.label} on={city === c.id} onPress={() => setCity(c.id)} />
          ))}
        </View>

        <ThemedText type="smallBold">
          {W.sports}{' '}
          <ThemedText type="small" themeColor="textSecondary">
            {W.sportsHint}
          </ThemedText>
        </ThemedText>
        <View style={styles.wrap}>
          {READY_SPORTS.map((s) => (
            <FilterChip key={s.id} label={s.label} on={sports.includes(s.id)} onPress={() => setSports((l) => toggle(l, s.id, READY_LIMITS.sports))} />
          ))}
        </View>

        <ThemedText type="smallBold">{W.when}</ThemedText>
        <View style={styles.wrap}>
          {choices.map((c) => (
            <FilterChip key={c.id} label={c.label} on={when === c.id} onPress={() => setWhen(c.id)} />
          ))}
        </View>

        <ThemedText type="smallBold">
          {W.bands}{' '}
          <ThemedText type="small" themeColor="textSecondary">
            {W.bandsHint}
          </ThemedText>
        </ThemedText>
        <View style={styles.wrap}>
          {READY_BANDS.map((b) => (
            <FilterChip key={b.id} label={b.label} accessibilityLabel={`${b.label}, ${b.hint}`} on={bands.includes(b.id)} onPress={() => setBands((l) => toggle(l, b.id, READY_BANDS.length))} />
          ))}
        </View>

        {city ? (
          <>
            <ThemedText type="smallBold">
              {W.areas}{' '}
              <ThemedText type="small" themeColor="textSecondary">
                {W.areasHint}
              </ThemedText>
            </ThemedText>
            {areaList === null ? (
              <ThemedText type="small" themeColor="textSecondary">
                Loading localities…
              </ThemedText>
            ) : areaList.length === 0 ? (
              <ThemedText type="small" themeColor="textSecondary">
                {W.noAreas}
              </ThemedText>
            ) : (
              <>
                {areaList.length > 10 ? (
                  <TextInput
                    value={areaQuery}
                    onChangeText={setAreaQuery}
                    placeholder={W.areaSearch}
                    placeholderTextColor={theme.textSecondary}
                    accessibilityLabel={W.areaSearch}
                    style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
                  />
                ) : null}
                <ScrollView style={styles.areas} nestedScrollEnabled>
                  <View style={styles.wrap}>
                    <FilterChip label={W.anywhere} on={areas.length === 0} onPress={() => setAreas([])} />
                    {shownAreas.slice(0, 40).map((a) => (
                      <FilterChip key={a} label={a} on={areas.includes(a)} onPress={() => setAreas((l) => toggle(l, a, READY_LIMITS.areas))} />
                    ))}
                  </View>
                </ScrollView>
              </>
            )}
          </>
        ) : null}

        <View style={[styles.privacy, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <ThemedText type="small" themeColor="textSecondary">
            {W.privacy} {W.ends(pickedWhen.to, today)}
          </ThemedText>
        </View>
        {problem ? (
          <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
            {problem}
          </ThemedText>
        ) : null}
        <Button label={busy ? W.saving : W.save} onPress={() => void save()} disabled={busy} />
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.cancel}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            Cancel
          </ThemedText>
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  band: { borderRadius: Radius.card, borderWidth: 1, padding: Spacing.three, gap: Spacing.two },
  title: { fontSize: 18, lineHeight: 24, fontWeight: 800 },
  row: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  sheet: { gap: Spacing.two, paddingBottom: Spacing.three },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: Spacing.three, minHeight: 44 },
  areas: { maxHeight: 180 },
  privacy: { borderWidth: 1, borderRadius: 12, padding: Spacing.three },
  cancel: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
});
