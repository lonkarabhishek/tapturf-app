/// <reference types="node" />
// Run: npx tsx --test src/lib/turfLabels.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';

import { agoWords, cardLabels } from './turfLabels';

const now = new Date(2026, 11, 28, 15, 0).getTime();
const base = { km: 2.43, claimed: false, open24: false };
const me = { trend: null, saved: false, viewedAt: null, now };

test('distance on the picture; nothing made up for a plain turf', () => {
  assert.deepEqual(cardLabels(base, me), { chip: null, away: '2.4 km', lines: [] });
  assert.equal(cardLabels({ ...base, km: 0.35 }, me).away, '350 m');
  assert.equal(cardLabels({ ...base, km: 23.6 }, me).away, '24 km');
});

test('Trending leads the picture; the owner moves under the name then', () => {
  assert.deepEqual(cardLabels({ ...base, claimed: true }, me), { chip: 'Owner on TapTurf', away: '2.4 km', lines: [] });
  assert.deepEqual(cardLabels({ ...base, claimed: true }, { ...me, trend: 3 }), { chip: 'Trending #3', away: '2.4 km', lines: ['Owner on TapTurf'] });
});

test('saved beats viewed; two lines at most', () => {
  assert.deepEqual(cardLabels({ ...base, open24: true }, { ...me, saved: true, viewedAt: now }).lines, ['You saved this', 'Open 24 hours']);
  assert.deepEqual(cardLabels(base, { ...me, viewedAt: now - 2 * 86_400_000 }).lines, ['You looked at it 2 days ago']);
  assert.deepEqual(cardLabels({ ...base, claimed: true, open24: true }, { ...me, trend: 1, saved: true }).lines, ['You saved this', 'Owner on TapTurf']);
});

test('ago words by calendar day', () => {
  assert.equal(agoWords(new Date(2026, 11, 28, 1, 0).getTime(), now), 'today');
  assert.equal(agoWords(new Date(2026, 11, 27, 23, 0).getTime(), now), 'yesterday');
  assert.equal(agoWords(new Date(2026, 11, 10).getTime(), now), '2 weeks ago');
});
