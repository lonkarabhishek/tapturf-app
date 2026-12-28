/// <reference types="node" />
// Run: npx tsx --test src/lib/photoSize.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';

import { largePhoto } from './photoSize';

test('a Google sign-in photo is asked for at 800 px; any other link is kept', () => {
  assert.equal(largePhoto('https://lh3.googleusercontent.com/a/ACg8abc=s96-c'), 'https://lh3.googleusercontent.com/a/ACg8abc=s800-c');
  assert.equal(largePhoto('https://lh3.googleusercontent.com/a/ACg8abc=s96'), 'https://lh3.googleusercontent.com/a/ACg8abc=s800-c');
  assert.equal(largePhoto('https://hwfsbpzercuoshodmnuf.supabase.co/storage/v1/object/public/avatars/x.jpg'), 'https://hwfsbpzercuoshodmnuf.supabase.co/storage/v1/object/public/avatars/x.jpg');
});
