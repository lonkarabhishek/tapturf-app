/// <reference types="node" />
// Run: npx tsx --test src/lib/regionTest.test.ts (the pure parts, in region.ts).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

const sha = async (s: string) => createHash('sha256').update(s).digest('hex');

test('the choice wins over the time zone; Automatic follows it, unsure zones stay India', async () => {
  const { abroadWith } = await import('./region');
  assert.equal(abroadWith('Asia/Kolkata', 'abroad'), true);
  assert.equal(abroadWith('Europe/London', 'india'), false);
  assert.equal(abroadWith('Europe/London', 'auto'), true);
  assert.equal(abroadWith('Asia/Kolkata', 'auto'), false);
  assert.equal(abroadWith('UTC', 'auto'), false);
  assert.equal(abroadWith(null, 'auto'), false);
});

test('only an id with the fingerprint is the tester; none for no id', async () => {
  const { isTesterId } = await import('./region');
  assert.equal(await isTesterId('00000000-0000-0000-0000-000000000000', sha), false);
  assert.equal(await isTesterId(null, sha), false);
  assert.equal(await isTesterId(process.env.TAPTURF_TESTER_ID, sha), !!process.env.TAPTURF_TESTER_ID);
});
