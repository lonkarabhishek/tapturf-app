/// <reference types="node" />
// Run: npx tsx --test src/lib/turfDetails.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';

import { scrubBookingApps } from '../shared/utils/bookingApps';
import { amenityLabels, hourLines, managedByParts, ownerPriceLine, shapeManagers } from './turfDetails';

test('facilities: the yes/no columns in the website words, then the free list without repeats', () => {
  assert.deepEqual(amenityLabels({ parking_available: true, washroom_available: false, has_drinking_water: true, has_floodlights: true, amenities: ['Parking', 'Flood lights', 'First aid', 'first aid', ' Lockers '] }), [
    'Free parking on premises',
    'Drinking water',
    'First aid',
    'Lockers',
  ]);
  assert.deepEqual(amenityLabels({}), []);
});

test('hours: by day, else the opening and closing time, else 24 hours; one line when every day agrees', () => {
  const none = { opening_hours: null, start_time: null, end_time: null, is_24x7: null, closed_days: null };
  assert.deepEqual(hourLines(none), []);
  assert.deepEqual(hourLines({ ...none, start_time: '06:00:00', end_time: '23:00:00' }), ['Every day: 6:00 AM to 11:00 PM']);
  assert.deepEqual(hourLines({ ...none, is_24x7: true, start_time: '06:00:00', end_time: '23:00:00' }), ['Every day: Open 24 hours']);
  // The column default (midnight to 23:59 with no 24 hours flag) is no fact.
  assert.deepEqual(hourLines({ ...none, start_time: '00:00:00', end_time: '23:59:00' }), []);
  const week = {
    monday: '6:00 AM – 11:00 PM',
    tuesday: '6:00 AM – 11:00 PM',
    wednesday: '6:00 AM – 11:00 PM',
    thursday: '6:00 AM – 11:00 PM',
    friday: '6:00 AM – 11:00 PM',
    saturday: '5:00 AM – 12:00 AM',
    sunday: 'Closed',
  };
  const lines = hourLines({ ...none, opening_hours: week });
  assert.equal(lines.length, 7);
  assert.equal(lines[0], 'Monday: 6:00 AM to 11:00 PM');
  assert.equal(lines[6], 'Sunday: Closed');
});

test('owner prices: dated, "last set" after 183 days, nothing unless claimed, set by the owner and shown', () => {
  const now = Date.parse('2026-12-28T08:00:00Z');
  assert.equal(ownerPriceLine({ price_owner_confirmed: true, price_verified_at: '2026-11-01T05:40:02Z' }, true, true, now), 'From the owner, set on 1 Nov 2026');
  assert.equal(ownerPriceLine({ price_owner_confirmed: true, price_verified_at: '2026-03-03T05:00:00Z' }, true, true, now), 'From the owner, last set on 3 Mar 2026');
  assert.equal(ownerPriceLine({ price_owner_confirmed: true, price_verified_at: null }, true, true, now), 'Prices from the owner');
  assert.equal(ownerPriceLine({ price_owner_confirmed: true, price_verified_at: '2026-11-01T05:40:02Z' }, false, true, now), null);
  assert.equal(ownerPriceLine({ price_owner_confirmed: false, price_verified_at: '2026-11-01T05:40:02Z' }, true, true, now), null);
  assert.equal(ownerPriceLine({ price_owner_confirmed: true, price_verified_at: '2026-11-01T05:40:02Z' }, true, false, now), null);
});

test('managed by: checked names, three shown, the rest counted', () => {
  assert.deepEqual(managedByParts(shapeManagers({ managers: [{ u: 'asha_r', v: true }], more: 0 })), [{ u: 'asha_r', v: true }]);
  assert.deepEqual(managedByParts(shapeManagers({ managers: [{ u: 'asha_r' }, { u: 'ravi_k' }], more: 0 })), [{ u: 'asha_r', v: false }, ' and ', { u: 'ravi_k', v: false }]);
  assert.deepEqual(managedByParts(shapeManagers({ managers: [{ u: 'aaa' }, { u: 'bbb' }, { u: 'ccc' }], more: 2 })), [{ u: 'aaa', v: false }, ', ', { u: 'bbb', v: false }, ', ', { u: 'ccc', v: false }, ' and 2 more']);
  assert.equal(managedByParts(shapeManagers({ managers: [{ u: 'Bad Name' }, { u: '9x' }] })), null);
  assert.equal(managedByParts(shapeManagers(null)), null);
});

test('booking-app names come out of a turf text, as on the website', () => {
  assert.equal(scrubBookingApps('Great turf with lights. Book on Playo for slots.'), 'Great turf with lights.');
  assert.equal(scrubBookingApps('Great turf with lights.'), 'Great turf with lights.');
});
