import assert from 'node:assert/strict';
import test from 'node:test';
import { boundPan, fitScale, outputSize, zoomAround } from '../../assets/js/webp-converter/geometry.js';

test('output sizing keeps fractional percentages and rounds each dimension', () => {
  assert.deepEqual(outputSize(1000, 333, 12.5), { scale: 12.5, width: 125, height: 42 });
  assert.deepEqual(outputSize(5, 3, 50), { scale: 50, width: 3, height: 2 });
});

test('output sizing clamps scale and keeps dimensions at least one pixel', () => {
  assert.deepEqual(outputSize(320, 240, 150), { scale: 100, width: 320, height: 240 });
  assert.deepEqual(outputSize(3000, 1, 0), { scale: 0.1, width: 3, height: 1 });
});

test('fit uses the tighter pane dimension and never enlarges the image', () => {
  assert.equal(fitScale(400, 200, 100, 100), 0.25);
  assert.equal(fitScale(200, 400, 100, 100), 0.25);
  assert.equal(fitScale(50, 50, 100, 100), 1);
});

test('pan centers an axis when the scaled image fits and clamps an overflowing axis', () => {
  assert.deepEqual(boundPan({ s: 2, tx: -1000, ty: 500 }, 150, 40, 200, 100), { tx: -100, ty: 10 });
  assert.deepEqual(boundPan({ s: 2, tx: 1000, ty: -20 }, 150, 40, 200, 100), { tx: 0, ty: 10 });
  assert.deepEqual(boundPan({ s: 1, tx: -15, ty: -500 }, 150, 200, 100, 100), { tx: -15, ty: -100 });
});

test('zoom keeps the same image point under the cursor before applying pan bounds', () => {
  assert.deepEqual(zoomAround({ s: 0.5, tx: -10, ty: 20 }, 2, 30, 50, 0.25), {
    s: 1, tx: -50, ty: -10
  });
});

test('zoom clamps to fit and 32×, using the clamped scale to anchor the cursor', () => {
  const view = { s: 1, tx: 0, ty: 0 };
  const minScale = fitScale(400, 200, 100, 100);
  assert.deepEqual(zoomAround(view, 0.01, 4, 8, minScale), { s: 0.25, tx: 3, ty: 6 });
  assert.deepEqual(zoomAround(view, 100, 4, 8, minScale), { s: 32, tx: -124, ty: -248 });
});
