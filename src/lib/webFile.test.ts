/// <reference types="node" />
// Run: npx tsx --test src/lib/webFile.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';

import { b64Bytes, collector, parseFileMsg, PIECE, safeName, type FileMsg } from './webFile';

const pieces = (bytes: Uint8Array, id = 'abc123'): FileMsg[] => {
  const n = Math.max(1, Math.ceil(bytes.length / PIECE));
  const out: FileMsg[] = [{ t: 'file-start', id, name: 'mini.mp4', type: 'video/mp4', size: bytes.length, n }];
  for (let i = 0; i < n; i++) out.push({ t: 'file-part', id, i, data: Buffer.from(bytes.subarray(i * PIECE, (i + 1) * PIECE)).toString('base64') });
  out.push({ t: 'file-end', id });
  return out;
};
const memorySink = () => {
  const s = { name: '', chunks: [] as Uint8Array[], closed: false, aborted: 0 };
  return { s, sink: { open: (n: string) => ((s.name = n), (s.chunks = [])), write: (b: Uint8Array) => s.chunks.push(b), close: () => (s.closed = true), abort: () => s.aborted++ } };
};

test('base64 to bytes matches node for every length', () => {
  for (const len of [0, 1, 2, 3, 4, 5, 100, 1000]) {
    const b = Uint8Array.from({ length: len }, (_, i) => (i * 37 + 11) & 255);
    assert.deepEqual(Buffer.from(b64Bytes(Buffer.from(b).toString('base64'))), Buffer.from(b));
  }
});

test('a file in pieces comes back whole, in order', () => {
  const bytes = Uint8Array.from({ length: PIECE * 2 + 1234 }, (_, i) => (i * 7) & 255);
  const { s, sink } = memorySink();
  const take = collector(sink);
  const steps = pieces(bytes).map((m) => take(m));
  assert.deepEqual(steps.at(-1), { at: 'done', name: 'mini.mp4', type: 'video/mp4', size: bytes.length });
  assert.ok(s.closed);
  assert.deepEqual(Buffer.concat(s.chunks.map((c) => Buffer.from(c))), Buffer.from(bytes));
});

test('out of order, too much or too little fails it; another id is ignored', () => {
  const bytes = Uint8Array.from({ length: PIECE + 10 }, (_, i) => i & 255);
  const [start, p0, p1, end] = pieces(bytes);
  let { s, sink } = memorySink();
  let take = collector(sink);
  take(start);
  assert.deepEqual(take(p1), { at: 'failed' }, 'a piece skipped');
  assert.equal(s.aborted, 1);
  ({ s, sink } = memorySink());
  take = collector(sink);
  take(start);
  take(p0);
  assert.deepEqual(take(end), { at: 'failed' }, 'ended short');
  ({ s, sink } = memorySink());
  take = collector(sink);
  take(start);
  assert.deepEqual(take({ t: 'file-part', id: 'other1', i: 0, data: '' }), { at: 'none' }, "another file's piece");
});

test('messages are checked; names made safe', () => {
  assert.equal(parseFileMsg('not json'), null);
  assert.equal(parseFileMsg(JSON.stringify({ t: 'file-start', id: 'a1', name: 'x', type: 'video/mp4', size: 10, n: 2 })), null, 'n must fit the size');
  assert.equal(parseFileMsg(JSON.stringify({ t: 'file-start', id: 'a1', name: 'x', type: 'video/mp4', size: 200 * 1024 * 1024, n: 1 })), null, 'too big');
  assert.equal(parseFileMsg(JSON.stringify({ t: 'file-part', id: 'a1', i: 0, data: 'not base64!' })), null);
  assert.deepEqual(parseFileMsg(JSON.stringify({ t: 'file-end', id: 'a1' })), { t: 'file-end', id: 'a1' });
  assert.equal(safeName('Kings XI v Royals.mp4'), 'Kings-XI-v-Royals.mp4');
  assert.equal(safeName('../../etc/passwd'), 'etc-passwd.mp4');
  assert.equal(safeName(''), 'tapturf.mp4');
});
