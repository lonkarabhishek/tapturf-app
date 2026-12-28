/// <reference types="node" />
// Run: npx tsx --test src/lib/scorePicks.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_ORDER, placePicks, sportOrder } from './scorePicks';

test('nothing known: Padel first, every sport once', () => {
  const o = sportOrder({ zone: null, recent: [] });
  assert.equal(o.order[0], 'padel');
  assert.equal(o.why, 'default');
  assert.deepEqual([...o.order].sort(), [...DEFAULT_ORDER].sort());
});

test('what they scored comes first, newest first, each once', () => {
  const o = sportOrder({ zone: 'Europe/London', recent: ['basketball', 'football', 'basketball', 'kabaddi'] });
  assert.deepEqual(o.order.slice(0, 2), ['basketball', 'football']);
  assert.equal(o.why, 'recent');
  assert.equal(new Set(o.order).size, o.order.length);
  assert.ok(!o.order.includes('kabaddi'), 'a sport the app does not score is left out');
});

test('no history: the picks for where the phone is', () => {
  assert.equal(sportOrder({ zone: 'Europe/Madrid', recent: [] }).order[0], 'padel');
  assert.equal(sportOrder({ zone: 'America/New_York', recent: [] }).order[0], 'pickleball');
  assert.equal(sportOrder({ zone: 'Australia/Sydney', recent: [] }).order[0], 'cricket');
  assert.equal(sportOrder({ zone: 'Asia/Singapore', recent: [] }).order[0], 'badminton');
  assert.equal(sportOrder({ zone: 'Europe/Berlin', recent: [] }).order[0], 'football');
  assert.equal(sportOrder({ zone: 'Europe/Berlin', recent: [] }).why, 'place');
  assert.deepEqual(placePicks('Antarctica/Troll'), []);
  assert.equal(sportOrder({ zone: 'Antarctica/Troll', recent: [] }).order[0], 'padel');
});
