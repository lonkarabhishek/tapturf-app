/// <reference types="node" />
// Run: npx tsx --test src/lib/region.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';

import { outsideIndia, zoneInIndia } from './region';

test('India by either name keeps Turfs', () => {
  assert.equal(outsideIndia('Asia/Kolkata'), false);
  assert.equal(outsideIndia('Asia/Calcutta'), false);
});

test('a real zone elsewhere is outside India', () => {
  for (const z of ['Europe/London', 'America/New_York', 'Asia/Dubai', 'Australia/Sydney', 'Asia/Kathmandu', 'Asia/Dhaka']) assert.equal(outsideIndia(z), true, z);
});

test('unsure counts as India: Turfs stay', () => {
  for (const z of [null, '', 'UTC', 'Etc/UTC', 'GMT', 'Etc/GMT', 'Etc/Unknown']) {
    assert.equal(zoneInIndia(z), null, String(z));
    assert.equal(outsideIndia(z), false, String(z));
  }
});
