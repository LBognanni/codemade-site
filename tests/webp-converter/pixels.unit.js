import assert from 'node:assert/strict';
import test from 'node:test';
import { applyFilters } from '../../assets/js/webp-converter/pixels.js';

const disabledFilters = { smooth: 0, merge: 0, levels: 256, snapAlpha: false };

test('disabled filters preserve all channels, including hidden color', () => {
  const data = new Uint8ClampedArray([50, 120, 200, 0]);
  applyFilters(data, 1, 1, disabledFilters);
  assert.deepEqual(Array.from(data), [50, 120, 200, 0]);
});

test('smoothing replicates boundary pixels and preserves alpha', () => {
  const data = new Uint8ClampedArray([
    0, 16, 32, 10, 16, 32, 48, 20,
    32, 48, 64, 30, 64, 80, 96, 40
  ]);
  applyFilters(data, 2, 2, { ...disabledFilters, smooth: 1 });
  assert.deepEqual(Array.from(data), [
    13, 29, 45, 10, 23, 39, 55, 20,
    31, 47, 63, 30, 45, 61, 77, 40
  ]);
});

test('smoothing a single pixel leaves it unchanged', () => {
  const data = new Uint8ClampedArray([12, 34, 56, 78]);
  applyFilters(data, 1, 1, { ...disabledFilters, smooth: 1 });
  assert.deepEqual(Array.from(data), [12, 34, 56, 78]);
});

test('merge uses the largest RGBA difference and compares with already merged pixels', () => {
  const data = new Uint8ClampedArray([
    10, 0, 0, 100, 15, 0, 0, 105, 16, 0, 0, 105, 16, 0, 0, 111
  ]);
  applyFilters(data, 4, 1, { ...disabledFilters, merge: 5 });
  assert.deepEqual(Array.from(data), [
    10, 0, 0, 100, 10, 0, 0, 100, 16, 0, 0, 105, 16, 0, 0, 111
  ]);
});

test('merge picks the closer neighbor and favors the left on ties', () => {
  const data = new Uint8ClampedArray([
    0, 0, 0, 255, 100, 0, 0, 255, 65, 0, 0, 255,
    80, 0, 0, 255, 90, 0, 0, 255, 70, 0, 0, 255
  ]);
  applyFilters(data, 3, 2, { ...disabledFilters, merge: 10 });
  assert.deepEqual(Array.from(data), [
    0, 0, 0, 255, 100, 0, 0, 255, 65, 0, 0, 255,
    80, 0, 0, 255, 80, 0, 0, 255, 65, 0, 0, 255
  ]);
});

test('posterization rounds each RGB channel to the nearest level and leaves alpha alone', () => {
  const data = new Uint8ClampedArray([42, 43, 127, 7, 128, 213, 255, 248]);
  applyFilters(data, 2, 1, { ...disabledFilters, levels: 4 });
  assert.deepEqual(Array.from(data), [0, 85, 85, 7, 170, 255, 255, 248]);
});

test('alpha snapping clears hidden colors and uses strict cutoff comparisons', () => {
  const data = new Uint8ClampedArray([
    1, 2, 3, 0, 4, 5, 6, 7, 7, 8, 9, 8, 10, 11, 12, 247, 13, 14, 15, 248
  ]);
  applyFilters(data, 5, 1, { ...disabledFilters, snapAlpha: true });
  assert.deepEqual(Array.from(data), [
    0, 0, 0, 0, 0, 0, 0, 0, 7, 8, 9, 8, 10, 11, 12, 247, 13, 14, 15, 255
  ]);
});

test('smoothing brings pixels into merge range before posterization', () => {
  const data = new Uint8ClampedArray([0, 0, 0, 255, 80, 80, 80, 255]);
  applyFilters(data, 2, 1, { ...disabledFilters, smooth: 1, merge: 40, levels: 6 });
  assert.deepEqual(Array.from(data), [0, 0, 0, 255, 0, 0, 0, 255]);
});

test('alpha snapping applies after merging', () => {
  const data = new Uint8ClampedArray([80, 80, 80, 7, 80, 80, 80, 8]);
  applyFilters(data, 2, 1, { ...disabledFilters, merge: 1, snapAlpha: true });
  assert.deepEqual(Array.from(data), [0, 0, 0, 0, 0, 0, 0, 0]);
});
