import assert from 'node:assert/strict';
import test from 'node:test';
import { describeOutput } from '../../assets/js/webp-converter/output.js';

test('WebP output replaces the source extension with .webp', () => {
  assert.deepEqual(describeOutput('image/webp', 'photo.large.jpg'), {
    label: 'WebP',
    filename: 'photo.large.webp',
  });
});

test('PNG fallback gets a PNG label and extension even for a WebP input', () => {
  assert.deepEqual(describeOutput('image/png', 'photo.webp'), {
    label: 'PNG',
    filename: 'photo.png',
  });
});

test('handles filenames without a usable basename or extension', () => {
  assert.equal(describeOutput('image/png').filename, 'image.png');
  assert.equal(describeOutput('image/webp', '.png').filename, 'image.webp');
  assert.equal(describeOutput('image/webp', 'photo').filename, 'photo.webp');
});

test('does not mislabel unknown output as WebP or PNG', () => {
  assert.equal(describeOutput('image/jpeg', 'photo.png'), null);
  assert.equal(describeOutput('', 'photo.png'), null);
});
