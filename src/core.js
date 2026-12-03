/**
 * CardinalityLimiter caps the number of distinct label-value groups that a
 * collector records. Once the cap is reached, any group that has not been
 * seen before is dropped instead of being recorded.
 *
 * The limiter is deliberately simple: it keeps a Set of seen group keys and
 * counts admissions. There is no eviction, no time-based expiry, and no
 * approximate membership structure. That keeps behaviour deterministic and
 * makes the memory bound easy to reason about: at most `limit` keys are held.
 *
 * A group key is produced by joining label values with a separator. The
 * separator is configurable so that callers whose label values may contain the
 * default separator can pick one that does not appear in their data. The
 * limiter does not try to escape or parse label values, which keeps the hot
 * path allocation-light and avoids surprising round-tripping rules.
 */
export class CardinalityLimiter {
  /**
   * @param {object} options
   * @param {number} options.limit Maximum number of distinct groups to admit.
   *   Must be a non-negative integer. A limit of 0 admits nothing.
   * @param {string} [options.separator='\u0000'] String used to join label
   *   values into a group key. Defaults to NUL because it is unlikely to occur
   *   in label values.
   */
  constructor({ limit, separator = '\u0000' } = {}) {
    if (!Number.isInteger(limit) || limit < 0) {
      throw new RangeError('limit must be a non-negative integer');
    }
    if (typeof separator !== 'string') {
      throw new TypeError('separator must be a string');
    }
    this.limit = limit;
    this.separator = separator;
    this.seen = new Set();
    this.admitted = 0;
    this.dropped = 0;
  }

  /**
   * Build the canonical key for a list of label values.
   *
   * Values are stringified with String() so that numbers and booleans are
   * accepted without a separate conversion step. The separator is inserted
   * between values only, so a single value is its own key.
   *
   * @param {Array<unknown>} values
   * @returns {string}
   */
  keyFor(values) {
    if (!Array.isArray(values)) {
      throw new TypeError('values must be an array');
    }
    return values.map((v) => String(v)).join(this.separator);
  }

  /**
   * Record a group. Returns true if the group is admitted (either already seen
   * or newly admitted within the limit) and false if it was dropped because the
   * limit is full.
   *
   * The method is idempotent for already-seen groups: they do not consume
   * additional capacity and always return true.
   *
   * @param {Array<unknown>} values
   * @returns {boolean}
   */
  record(values) {
    const key = this.keyFor(values);
    if (this.seen.has(key)) {
      return true;
    }
    if (this.seen.size >= this.limit) {
      this.dropped += 1;
      return false;
    }
    this.seen.add(key);
    this.admitted += 1;
    return true;
  }

  /**
   * @returns {number} Number of distinct groups admitted so far.
   */
  get size() {
    return this.seen.size;
  }

  /**
   * @returns {number} Number of groups rejected because the limit was full.
   */
  get droppedCount() {
    return this.dropped;
  }
}
