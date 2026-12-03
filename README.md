# metric-label-cardinality-limiter-kit

Caps how many unique label-value groups a collector records by discarding extras past a limit.

```js
import { CardinalityLimiter } from './src/index.js';

const limiter = new CardinalityLimiter({ limit: 2 });

limiter.record(['GET', '/health']); // true
limiter.record(['GET', '/metrics']); // true
limiter.record(['GET', '/health']); // true  (already known)
limiter.record(['POST', '/orders']); // false (limit reached)

limiter.size;         // 2
limiter.droppedCount; // 1
```

## Why this exists

A metrics collector that labels every request by path, user, or query string will
grow without bound: each new label value creates a new time series, and a busy
service can produce millions of them. The usual fix is to stop recording new
series once a budget is exhausted. This library implements that budget as a
simple admission cap.

The trade-off is deliberate: admission is first-come, first-served, and there is
no eviction. That means an early burst of low-value groups can consume the whole
budget and lock out later, more interesting groups. A more sophisticated
limiter would evict or sample, but that introduces time-dependent behaviour and
makes the cap harder to reason about. Here the state is a `Set` of at most
`limit` keys, and every decision is a pure function of the groups seen so far.

## The awkward edge

Label values are joined with a separator to form the group key. If a label value
contains the separator, two different groups can collapse into one key. The
default separator is `"\u0000"` (NUL), which is unlikely to appear in label
values. If your values can contain NUL, pass a different `separator` — but no
separator is universally safe, so pick one that does not occur in your data.

## API

### `new CardinalityLimiter({ limit, separator })`

- `limit` — non-negative integer. Maximum number of distinct groups to admit.
  Throws `RangeError` otherwise. A limit of `0` admits nothing.
- `separator` — string used to join label values into a group key. Defaults to
  `"\u0000"`. Throws `TypeError` if not a string.

### `limiter.record(values)`

`values` is an array of label values. Each value is converted with `String()`.
Returns `true` if the group is admitted (newly or already seen) and `false` if
it was dropped because the limit is full. Throws `TypeError` if `values` is not
an array.

### `limiter.keyFor(values)`

Returns the canonical key for `values` using the limiter's separator. Useful for
debugging collisions. Throws `TypeError` if `values` is not an array.

### `limiter.size`

Number of distinct groups admitted so far.

### `limiter.droppedCount`

Number of groups rejected because the limit was full. Re-recording a known
group does not increment this.
