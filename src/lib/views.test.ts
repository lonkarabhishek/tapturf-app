/// <reference types="node" />
// Run: npx tsx --test src/lib/views.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';

import { auctionViewsLabel, auctionViewsOf, indiaDay, noteView, toViewCount, viewsLabel } from './views';

test('the count: both numbers or none; unique never above views', () => {
  assert.deepEqual(toViewCount({ views: 12, viewers: 5 }), { views: 12, viewers: 5 });
  assert.deepEqual(toViewCount({ views: 3, viewers: 9 }), { views: 3, viewers: 3 });
  assert.equal(toViewCount({ views: null }), null);
  assert.equal(toViewCount({ views: 2.5, viewers: 1 }), null);
  assert.equal(toViewCount(null), null);
});

test('the words: unique views, every count from 1, none at 0', () => {
  assert.equal(viewsLabel({ views: 1, viewers: 1 }), '1 unique view');
  assert.equal(viewsLabel({ views: 3000, viewers: 1204 }), '1,204 unique views');
  assert.equal(viewsLabel({ views: 4, viewers: 0 }), null);
  assert.equal(viewsLabel(null), null);
});

test("unique is a phone's first view of a link on an India day", () => {
  const nine = Date.parse('2026-12-28T09:00:00+05:30');
  assert.equal(indiaDay(Date.parse('2026-12-28T23:59:00+05:30')), '2026-12-28');
  assert.equal(indiaDay(Date.parse('2026-12-29T00:01:00+05:30')), '2026-12-29');
  const a = noteView([], 'live', 'abc123def456', nine);
  assert.equal(a.unique, true);
  assert.equal(noteView(a.seen, 'live', 'abc123def456', nine + 3600_000).unique, false, 'the same day: not unique');
  assert.equal(noteView(a.seen, 'tournament', 'abc123def456', nine).unique, true, 'another kind: its own');
  assert.equal(noteView(a.seen, 'live', 'abc123def456', nine + 86_400_000).unique, true, 'the next day: unique again');
  assert.equal(
    noteView(
      Array.from({ length: 300 }, (_, i) => `x:${i}`),
      'live',
      'c',
      nine,
    ).seen.length,
    300,
    '300 kept at most',
  );
});

test('an auction: the total of its own page, said as views (repeats are in it), every count from 1', () => {
  assert.equal(auctionViewsOf({ abcdefghij12: 17 }, 'abcdefghij12'), 17);
  assert.equal(auctionViewsOf({ abcdefghij12: 0 }, 'abcdefghij12'), 0);
  assert.equal(auctionViewsOf({}, 'abcdefghij12'), null, 'not answered');
  assert.equal(auctionViewsOf({ abcdefghij12: 2.5 }, 'abcdefghij12'), null);
  assert.equal(auctionViewsOf({ abcdefghij12: -1 }, 'abcdefghij12'), null);
  assert.equal(auctionViewsOf([17], 'abcdefghij12'), null);
  assert.equal(auctionViewsOf(null, 'abcdefghij12'), null);
  assert.equal(auctionViewsLabel(1), '1 view');
  assert.equal(auctionViewsLabel(39476), '39,476 views');
  assert.equal(auctionViewsLabel(0), null);
  assert.equal(auctionViewsLabel(null), null);
});
