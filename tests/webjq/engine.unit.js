import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { evaluate, JqError, parse } from '../../assets/js/webjq/interpreter.js';
import { jqCases } from './jq-cases.js';

const run = (filter, input) => [...evaluate(parse(filter), [input])];

for (const [group, cases] of Object.entries(jqCases)) {
  describe(group, () => {
    for (const { name, filter, input, expected } of cases) {
      test(name, () => assert.deepEqual(run(filter, input), expected, filter));
    }
  });
}

describe('errors', () => {
  for (const [filter, message] of [
    ['. |', /end of filter/],
    ['.[] @', /unexpected character/],
    ['"unfinished', /unterminated string/],
    [String.raw`"\u010z"`, /invalid \\u escape/],
    [String.raw`"\(.`, /unterminated string interpolation/],
    ['if . then 1', /expected "end"/],
    ['map(1; 2)', /map\/2 is not defined/],
    ['def f: .; f', /isn't supported/]
  ]) {
    test(`rejects ${filter} as a syntax error`, () => {
      assert.throws(() => parse(filter), { name: 'SyntaxError', message });
    });
  }

  for (const [filter, input, message] of [
    ['.name', 1, /Cannot index number/],
    ['. / 0', 1, /divisor is zero/],
    ['tonumber', 'not a number', /Cannot parse/],
    ['getpath("name")', {}, /path.*array/i],
    ['@csv', [1, {}], /not valid in a csv row/],
    ['test("[")', 'abc', /not a valid regex/]
  ]) {
    test(`${filter} throws a jq runtime error`, () => {
      assert.throws(() => run(filter, input), error => error instanceof JqError && message.test(error.message));
    });
  }

  test('try catches a structured error without stringifying its value', () => {
    assert.deepEqual(run('try error({code: 42}) catch .code', null), [42]);
  });

  test('results emitted before a runtime error are observable', () => {
    const results = evaluate(parse('1, error("broken")'), [null]);
    assert.deepEqual(results.next(), { value: 1, done: false });
    assert.throws(() => results.next(), error => error instanceof JqError && error.value === 'broken');
  });
});

describe('evaluation lifecycle', () => {
  test('evaluates each input independently and in order', () => {
    const filter = parse('.books[] | select(.stock > 0) | {title, price}');
    const inputs = [
      { books: [{ title: 'Night Ferry', stock: 12, price: 14.99 }, { title: 'Small Engines', stock: 0, price: 32 }] },
      { books: [] },
      { books: [{ title: 'The Salt Road', stock: 4, price: 18.5 }] }
    ];
    assert.deepEqual([...evaluate(filter, inputs)], [
      { title: 'Night Ferry', price: 14.99 },
      { title: 'The Salt Road', price: 18.5 }
    ]);
  });

  test('reuses a parsed filter without mutating its input', () => {
    const filter = parse('.values |= sort | [.values[], path(.values[-1])]');
    const input = { values: Object.freeze([3, 1, 2]) };
    assert.deepEqual([...evaluate(filter, [input])], [[1, 2, 3, ['values', -1]]]);
    assert.deepEqual([...evaluate(filter, [{ values: [9, 7] }])], [[7, 9, ['values', -1]]]);
    assert.deepEqual(input, { values: [3, 1, 2] });
  });

  test('short-circuiting consumers do not evaluate unused results', () => {
    assert.deepEqual(run('limit(3; range(1e12))', null), [0, 1, 2]);
    assert.deepEqual(run('first(1, error("unreachable"))', null), [1]);
  });

  test('interleaved evaluations keep their variable bindings separate', () => {
    const filter = parse('. as $value | ($value, $value + 1)');
    const left = evaluate(filter, [10]);
    const right = evaluate(filter, [20]);
    assert.equal(left.next().value, 10);
    assert.equal(right.next().value, 20);
    assert.deepEqual([...left], [11]);
    assert.deepEqual([...right], [21]);
  });
});
