import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getDimensions } from '../../assets/js/svg-to-png/dimensions.js';

test('explicit sizes take precedence over the viewBox', () => {
  assert.deepEqual(getDimensions({ width: '24px', height: '16', viewBox: '0 0 48 32' }, 2), {
    width: 24,
    height: 16,
    outWidth: 48,
    outHeight: 32
  });
});

test('viewBox dimensions work with comma and whitespace separators and a nonzero origin', () => {
  assert.deepEqual(getDimensions({ width: null, height: null, viewBox: '  -10, 5 32,16  ' }, 2), {
    width: 32,
    height: 16,
    outWidth: 64,
    outHeight: 32
  });
});

test('percentage dimensions use both sizes from the viewBox', () => {
  assert.deepEqual(getDimensions({ width: '100%', height: '20', viewBox: '0 0 80 40' }, 1), {
    width: 80,
    height: 40,
    outWidth: 80,
    outHeight: 40
  });
});

test('absent, incomplete, and percentage sizes without a viewBox use the default', () => {
  const expected = { width: 300, height: 150, outWidth: 150, outHeight: 75 };

  assert.deepEqual(getDimensions({ width: null, height: null, viewBox: null }, 0.5), expected);
  assert.deepEqual(getDimensions({ width: '50', height: null, viewBox: null }, 0.5), expected);
  assert.deepEqual(getDimensions({ width: '100%', height: '50%', viewBox: null }, 0.5), expected);
});

test('scaled output rounds to whole pixels with a one-pixel minimum', () => {
  assert.deepEqual(getDimensions({ width: '0.5', height: '5', viewBox: null }, 0.5), {
    width: 0.5,
    height: 5,
    outWidth: 1,
    outHeight: 3
  });
});

test('invalid explicit sizes cannot determine dimensions', () => {
  assert.equal(getDimensions({ width: 'auto', height: '12', viewBox: '0 0 20 20' }, 1), null);
  assert.equal(getDimensions({ width: '12', height: '0', viewBox: null }, 1), null);
});

test('a viewBox with missing, nonnumeric, or zero sizes cannot determine dimensions', () => {
  assert.equal(getDimensions({ viewBox: '0 0 12' }, 1), null);
  assert.equal(getDimensions({ viewBox: '0 0 nope 12' }, 1), null);
  assert.equal(getDimensions({ viewBox: '0 0 12 0' }, 1), null);
});
