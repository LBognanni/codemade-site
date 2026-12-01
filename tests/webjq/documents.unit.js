import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseDocs } from '../../assets/js/webjq/documents.js';

test('accepts one JSON document or a stream with nested values and escaped quotes', () => {
  assert.deepEqual(parseDocs('  [1, 2]  '), [[1, 2]]);
  assert.deepEqual(parseDocs(String.raw`{"nested":["}\""]}[2]
"text" false
null`), [{ nested: ['}"'] }, [2], 'text', false, null]);
});

test('rejects empty input and malformed documents in a stream', () => {
  assert.throws(() => parseDocs(' \n '), /Nothing to parse/);
  assert.throws(() => parseDocs('{"valid": true}\n[1,]'), SyntaxError);
  assert.throws(() => parseDocs('{"valid": true}\n{"bad": "unterminated'), SyntaxError);
});
