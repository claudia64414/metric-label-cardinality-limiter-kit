import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CardinalityLimiter } from '../src/index.js';

// A limit of 0 is the smallest legal configuration and is easy to get wrong:
// the first record must be dropped, not admitted.
test('limit 0 admits nothing', () => {
  const limiter = new CardinalityLimiter({ limit: 0 });
  assert.equal(limiter.record(['a']), false);
  assert.equal(limiter.size, 0);
  assert.equal(limiter.droppedCount, 1);
});

// Distinct groups are admitted until the cap is reached.
test('admits distinct groups up to the limit', () => {
  const limiter = new CardinalityLimiter({ limit: 2 });
  assert.equal(limiter.record(['a']), true);
  assert.equal(limiter.record(['b']), true);
  assert.equal(limiter.size, 2);
  assert.equal(limiter.droppedCount, 0);
});

// A group past the cap is dropped and does not consume capacity.
test('drops groups past the limit', () => {
  const limiter = new CardinalityLimiter({ limit: 1 });
  assert.equal(limiter.record(['a']), true);
  assert.equal(limiter.record(['b']), false);
  assert.equal(limiter.size, 1);
  assert.equal(limiter.droppedCount, 1);
});

// Re-recording a known group is always true and never counts as a drop.
test('re-recording a known group succeeds without consuming capacity', () => {
  const limiter = new CardinalityLimiter({ limit: 1 });
  assert.equal(limiter.record(['a']), true);
  assert.equal(limiter.record(['a']), true);
  assert.equal(limiter.size, 1);
  assert.equal(limiter.droppedCount, 0);
});

// Values are stringified, so 1 and '1' collapse to the same group.
test('stringifies values so 1 and "1" share a group', () => {
  const limiter = new CardinalityLimiter({ limit: 1 });
  assert.equal(limiter.record([1]), true);
  assert.equal(limiter.record(['1']), true);
  assert.equal(limiter.size, 1);
});

// The separator is inserted between values, not around them. A single value
// is its own key, so ['a|b'] and ['a', 'b'] intentionally collide here.
test('joins values with the separator', () => {
  const limiter = new CardinalityLimiter({ limit: 3, separator: '|' });
  assert.equal(limiter.record(['a', 'b']), true);
  assert.equal(limiter.record(['a|b']), true);
  assert.equal(limiter.record(['a', '|b']), true);
  assert.equal(limiter.size, 2);
});

// A custom separator that appears inside values can collide groups; this is a
// documented consequence of the simple join, not a bug to work around.
test('separator collisions are possible and predictable', () => {
  const limiter = new CardinalityLimiter({ limit: 1, separator: ',' });
  assert.equal(limiter.record(['a,b']), true);
  assert.equal(limiter.record(['a', 'b']), true);
  assert.equal(limiter.size, 1);
});

// Invalid limits are rejected eagerly so callers learn about them at setup.
test('rejects a negative limit', () => {
  assert.throws(() => new CardinalityLimiter({ limit: -1 }), RangeError);
});

// Non-integer limits are also rejected.
test('rejects a non-integer limit', () => {
  assert.throws(() => new CardinalityLimiter({ limit: 1.5 }), RangeError);
});

// Non-array input is a programming error and is reported as one.
test('rejects non-array values', () => {
  const limiter = new CardinalityLimiter({ limit: 1 });
  assert.throws(() => limiter.record('a'), TypeError);
});

// A non-string separator is rejected at construction time.
test('rejects a non-string separator', () => {
  assert.throws(
    () => new CardinalityLimiter({ limit: 1, separator: 7 }),
    TypeError
  );
});

// keyFor is exposed and matches the key used by record.
test('keyFor exposes the canonical key', () => {
  const limiter = new CardinalityLimiter({ limit: 1, separator: ':' });
  assert.equal(limiter.keyFor(['x', 'y']), 'x:y');
  assert.equal(limiter.keyFor([true, 3]), 'true:3');
});
