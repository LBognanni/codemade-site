import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertJsonToYaml } from '../../assets/js/json-to-yaml/convert.js';

test('converts nested objects and arrays with two-space indentation', () => {
  const json = '  {"service":{"enabled":true,"ports":[80,443],"metadata":{"note":null}}}\n';
  assert.equal(convertJsonToYaml(json), [
    'service:',
    '  enabled: true',
    '  ports:',
    '    - 80',
    '    - 443',
    '  metadata:',
    '    note: null',
    '',
  ].join('\n'));
});

test('converts top-level scalars and preserves strings that resemble YAML booleans', () => {
  assert.equal(convertJsonToYaml('null'), 'null\n');
  assert.equal(convertJsonToYaml('true'), 'true\n');
  assert.equal(convertJsonToYaml('42'), '42\n');
  assert.equal(convertJsonToYaml('"true"'), "'true'\n");
  assert.equal(convertJsonToYaml('""'), "''\n");
});

test('returns empty output for blank input', () => {
  assert.equal(convertJsonToYaml(''), '');
  assert.equal(convertJsonToYaml(' \n\t '), '');
});

test('throws a syntax error for malformed JSON', () => {
  assert.throws(() => convertJsonToYaml('{"items":[1,]}'), SyntaxError);
});

test('does not wrap long strings containing spaces', () => {
  const description = 'word '.repeat(30) + 'end';
  const json = JSON.stringify({ description });
  assert.equal(convertJsonToYaml(json), `description: ${description}\n`);
});
