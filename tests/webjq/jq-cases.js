// Expected results are ordered outputs from jq 1.7.
// No outputs is [], one null is [null], and one empty array is [[]].
export const jqCases = {
  'syntax and streams': [
    {
      name: 'identity preserves a value',
      filter: '.',
      input: { a: [null, false] },
      expected: [{ a: [null, false] }]
    },
    {
      name: 'comments after a filter',
      filter: '.a # ignore | trailing tokens',
      input: { a: 1 },
      expected: [1]
    },
    {
      name: 'precedence, parentheses, and numeric literals',
      filter: '[-2 + 3 * 4, (2 + 3) * 4, 1.2e2 / 4, 10 % 4]',
      input: null,
      expected: [[10, 20, 30, 2]]
    },
    {
      name: 'pipe applies its right side to each left result',
      filter: '(1, 2) | (., . + 10)',
      input: null,
      expected: [1, 11, 2, 12]
    },
    {
      name: 'array construction collects a stream',
      filter: '[.[] | select(. > 1)]',
      input: [1, 2, 3],
      expected: [[2, 3]]
    },
    {
      name: 'empty differs from null',
      filter: 'empty, null, [empty]',
      input: null,
      expected: [null, []]
    },
    {
      name: 'object construction uses computed keys and shorthand',
      filter: '{name, (.field): .n}',
      input: { name: 'Ada', field: 'score', n: 3 },
      expected: [{ name: 'Ada', score: 3 }]
    },
    {
      name: 'object construction produces a result for each value',
      filter: '{a: (1, 2), b: (3, 4)}',
      input: null,
      expected: [{ a: 1, b: 3 }, { a: 1, b: 4 }, { a: 2, b: 3 }, { a: 2, b: 4 }]
    },
    {
      name: 'interpolation runs filters and preserves escapes',
      filter: String.raw`"\(.name | ascii_upcase)\t\(.scores | add)\n\u2603"`,
      input: { name: 'Ada', scores: [2, 3] },
      expected: ['ADA\t5\n☃']
    }
  ],
  'access and paths': [
    {
      name: 'quoted keys and bracket access',
      filter: String.raw`."a b"["quoted\"key"]`,
      input: { 'a b': { 'quoted"key': 7 } },
      expected: [7]
    },
    {
      name: 'missing fields return null',
      filter: '.missing.deep',
      input: {},
      expected: [null]
    },
    {
      name: 'indexing does not read inherited properties',
      filter: '[.constructor, .__proto__]',
      input: {},
      expected: [[null, null]]
    },
    {
      name: 'double-underscore keys work as ordinary JSON data',
      filter: 'setpath(["__proto__", "value"]; 5) | [keys, .__proto__.value]',
      input: {},
      expected: [[['__proto__'], 5]]
    },
    {
      name: 'negative indices and open slice bounds',
      filter: '[.[-1], .[20], .[1:-1], .[:-2], .[2:]]',
      input: [1, 2, 3, 4],
      expected: [[4, null, [2, 3], [1, 2], [3, 4]]]
    },
    {
      name: 'string slicing counts Unicode code points',
      filter: '.[1:3]',
      input: 'A😀éZ',
      expected: ['😀é']
    },
    {
      name: 'object iteration yields values',
      filter: '.[]',
      input: { x: 'first', a: 'second' },
      expected: ['first', 'second']
    },
    {
      name: 'optional indexing suppresses a type error',
      filter: '[.[] | .name?]',
      input: [{ name: 'Ada' }, 7, {}],
      expected: [['Ada', null]]
    },
    {
      name: 'recursive descent yields parents and children in order',
      filter: '..',
      input: { a: [1, 2] },
      expected: [{ a: [1, 2] }, [1, 2], 1, 2]
    },
    {
      name: 'filtered paths exclude the root and include array indices',
      filter: '[paths(numbers)]',
      input: { a: [1, false], b: 2 },
      expected: [[['a', 0], ['b']]]
    },
    {
      name: 'path reports a missing nested path',
      filter: 'path(.a.b[1])',
      input: {},
      expected: [['a', 'b', 1]]
    },
    {
      name: 'getpath and setpath build nested values and pad arrays',
      filter: 'setpath(["a", 2, "b"]; 7) | [getpath(["a", 2, "b"]), .a]',
      input: null,
      expected: [[7, [null, null, { b: 7 }]]]
    },
    {
      name: 'deleting multiple array indices uses the original positions',
      filter: 'delpaths([[0], [2]])',
      input: [1, 2, 3, 4],
      expected: [[2, 4]]
    },
    {
      name: 'delete and pick work with nested paths',
      filter: 'del(.a.x) | pick(.a.y, .b)',
      input: { a: { x: 1, y: 2, z: 3 }, b: 4, c: 5 },
      expected: [{ a: { y: 2 }, b: 4 }]
    }
  ],
  'control flow and updates': [
    {
      name: 'only null and false are false in conditions',
      filter: '[.[] | if . then "yes" else "no" end]',
      input: [null, false, 0, '', [], {}],
      expected: [['no', 'no', 'yes', 'yes', 'yes', 'yes']]
    },
    {
      name: 'and / or short circuit',
      filter: '[(false and error("unreachable")), (true or error("unreachable")), (0 | not)]',
      input: null,
      expected: [[false, true, false]]
    },
    {
      name: 'alternative keeps all non-false left outputs',
      filter: '(false, null, 0, 2) // 7',
      input: null,
      expected: [0, 2]
    },
    {
      name: 'alternative falls back when the left emits no usable values',
      filter: '(false, empty, null) // (2, 3)',
      input: null,
      expected: [2, 3]
    },
    {
      name: 'alternative lets errors from the left propagate',
      filter: 'try (error("broken") // "fallback") catch .',
      input: null,
      expected: ['broken']
    },
    {
      name: 'alternative in a path falls back when the first value is false',
      filter: '(.a // .b) |= . + 1',
      input: { a: false, b: 2 },
      expected: [{ a: false, b: 3 }]
    },
    {
      name: 'alternative in a path also lets errors propagate',
      filter: 'try path(error("broken") // .a) catch .',
      input: { a: 1 },
      expected: ['broken']
    },
    {
      name: 'elif selects another branch',
      filter: 'if . < 0 then "negative" elif . == 0 then "zero" else "positive" end',
      input: 0,
      expected: ['zero']
    },
    {
      name: 'as keeps the original input and supports destructuring',
      filter: '.data as [$x, {y: $y}] | {name, total: ($x + $y), $x}',
      input: { name: 'Ada', data: [2, { y: 3 }] },
      expected: [{ name: 'Ada', total: 5, x: 2 }]
    },
    {
      name: 'a shadowed binding does not change the outer binding',
      filter: '1 as $x | (2 as $x | $x), $x',
      input: null,
      expected: [2, 1]
    },
    {
      name: 'reduce returns the final accumulator',
      filter: 'reduce .[] as $n (0; . + $n)',
      input: [1, 2, 3],
      expected: [6]
    },
    {
      name: 'foreach emits each transformed accumulator',
      filter: 'foreach .[] as $n (0; . + $n; {sum: ., value: $n})',
      input: [2, 3],
      expected: [{ sum: 2, value: 2 }, { sum: 5, value: 3 }]
    },
    {
      name: 'plain assignment uses the whole input on its right',
      filter: '.a = .b',
      input: { a: 1, b: 7 },
      expected: [{ a: 7, b: 7 }]
    },
    {
      name: 'plain assignment emits one document per right-hand result',
      filter: '.a = (2, 3)',
      input: { a: 1 },
      expected: [{ a: 2 }, { a: 3 }]
    },
    {
      name: 'update assignment uses only the first output for each old value',
      filter: '.a |= (.+1, .+2)',
      input: { a: 1 },
      expected: [{ a: 2 }]
    },
    {
      name: 'arithmetic, slice, and default assignment',
      filter: '.n += 5 | .a[1:3] = [8] | .fallback //= 9',
      input: { n: 2, a: [1, 2, 3, 4], fallback: null },
      expected: [{ n: 7, a: [1, 8, 4], fallback: 9 }]
    },
    {
      name: 'empty in an object update deletes the key',
      filter: '.a |= empty',
      input: { a: 1, b: 2 },
      expected: [{ b: 2 }]
    },
    {
      name: 'array update removes only the selected elements',
      filter: '(.[] | select(. % 2 == 0)) |= empty',
      input: [1, 2, 3, 4],
      expected: [[1, 3]]
    },
    {
      name: 'empty on the same array path twice deletes only one element',
      filter: '(.[0], .[0]) |= empty',
      input: [1, 2, 3],
      expected: [[2, 3]]
    },
    {
      name: 'range supports descending steps and an exclusive end',
      filter: 'range(5; 0; -2)',
      input: null,
      expected: [5, 3, 1]
    },
    {
      name: 'while yields before updating; until yields only the terminal value',
      filter: 'while(. < 4; . * 2), until(. >= 4; . * 2)',
      input: 1,
      expected: [1, 2, 4]
    }
  ],
  'collections and comparisons': [
    {
      name: 'type ordering applies to sort',
      filter: 'sort',
      input: [{}, [1], 'x', true, 2, false, null, 1],
      expected: [[null, false, true, 1, 2, 'x', [1], {}]]
    },
    {
      name: 'object comparison ignores key insertion order',
      filter: '.left == .right',
      input: { left: { a: 1, b: [2] }, right: { b: [2], a: 1 } },
      expected: [true]
    },
    {
      name: 'sort_by compares multiple keys in order',
      filter: 'sort_by(.group, .rank) | map(.rank)',
      input: [{ group: 'b', rank: 1 }, { group: 'a', rank: 3 }, { group: 'a', rank: 2 }],
      expected: [[2, 3, 1]]
    },
    {
      name: 'group_by and unique_by group on a computed key',
      filter: '[group_by(. % 2), unique_by(. % 2)]',
      input: [3, 2, 5, 4, 3],
      expected: [[[[2, 4], [3, 5, 3]], [2, 3]]]
    },
    {
      name: 'add handles nulls and empty arrays',
      filter: '[.[] | add]',
      input: [[], [null, 3, null], ['a', 'b'], [[1], [2]]],
      expected: [[null, 3, 'ab', [1, 2]]]
    },
    {
      name: 'contains searches nested values; inside reverses the operands',
      filter: '[contains({a: ["fo"]}), ({a: ["fo"]} | inside({a: ["foo", "bar"]}))]',
      input: { a: ['foo', 'bar'] },
      expected: [[true, true]]
    },
    {
      name: 'array subtraction uses structural equality',
      filter: '. - [{a: 1}]',
      input: [{ a: 1 }, 2, { a: 1 }],
      expected: [[2]]
    },
    {
      name: 'object multiplication recursively merges shared keys',
      filter: '.left * .right',
      input: { left: { a: { x: 1, y: 2 } }, right: { a: { y: 3, z: 4 } } },
      expected: [{ a: { x: 1, y: 3, z: 4 } }]
    },
    {
      name: 'with_entries maps keys and values',
      filter: 'with_entries(.key |= ascii_upcase | .value *= 2)',
      input: { a: 1, b: 2 },
      expected: [{ A: 2, B: 4 }]
    },
    {
      name: 'map flattens filter outputs and skips empty results',
      filter: 'map(select(. > 1) | (., . * 10))',
      input: [1, 2, 3],
      expected: [[2, 20, 3, 30]]
    },
    {
      name: 'map_values can drop and transform array elements in the same pass',
      filter: 'map_values(select(. % 2 == 0) * 10)',
      input: [1, 2, 3, 4],
      expected: [[20, 40]]
    },
    {
      name: 'flatten with a depth preserves deeper arrays',
      filter: 'flatten(1)',
      input: [1, [2, [3]], [4]],
      expected: [[1, 2, [3], 4]]
    },
    {
      name: 'empty generators give the expected any/all identities',
      filter: '[any(.[]; . > 0), all(.[]; . > 0)]',
      input: [],
      expected: [[false, true]]
    },
    {
      name: 'walk transforms nested numbers without changing other values',
      filter: 'walk(if type == "number" then . + 1 else . end)',
      input: { a: [1, { b: 2 }], c: '3' },
      expected: [{ a: [2, { b: 3 }], c: '3' }]
    },
    {
      name: 'transpose pads short rows with null',
      filter: 'transpose',
      input: [[1, 2], [3]],
      expected: [[[1, 3], [2, null]]]
    }
  ],
  'text, formats, and regex': [
    {
      name: 'Unicode length, byte length, and code point round trip',
      filter: '[length, utf8bytelength, explode, (explode | implode)]',
      input: '😀é',
      expected: [[2, 6, [128512, 233], '😀é']]
    },
    {
      name: 'JSON encoding round trips nested data',
      filter: 'tojson | fromjson',
      input: { a: ['é', null] },
      expected: [{ a: ['é', null] }]
    },
    {
      name: 'string search includes overlapping matches',
      filter: '[indices("aa"), index("aa"), rindex("aa")]',
      input: 'aaa',
      expected: [[[0, 1], 0, 1]]
    },
    {
      name: 'split and join preserve empty fields',
      filter: 'split(",") | join(":")',
      input: 'a,,b,',
      expected: ['a::b:']
    },
    {
      name: 'CSV quotes strings and escapes quotes',
      filter: '@csv',
      input: ['a"b', 2, true, null],
      expected: ['"a""b",2,true,']
    },
    {
      name: 'TSV escapes special characters and emits null as empty',
      filter: '@tsv',
      input: ['a\tb\nc\rd\\e', null, false],
      expected: ['a\\tb\\nc\\rd\\\\e\t\tfalse']
    },
    {
      name: 'formatted interpolation escapes only the interpolated part',
      filter: String.raw`@uri "https://example.com/?q=\(.)"`,
      input: 'a b&é',
      expected: ['https://example.com/?q=a%20b%26%C3%A9']
    },
    {
      name: 'HTML escapes ampersands, angle brackets, and quotes',
      filter: '@html',
      input: `<a title="'">&`,
      expected: ['&lt;a title=&quot;&apos;&quot;&gt;&amp;']
    },
    {
      name: 'base64 encodes and decodes UTF-8',
      filter: '[@base64, (@base64 | @base64d)]',
      input: 'é😀',
      expected: [['w6nwn5iA', 'é😀']]
    },
    {
      name: 'regex flags enable case-insensitive matching',
      filter: '[test("abc"), test("abc"; "i")]',
      input: 'ABC',
      expected: [[false, true]]
    },
    {
      name: 'capture returns named groups',
      filter: 'capture("(?<name>[a-z]+)=(?<value>[0-9]+)")',
      input: 'id=42',
      expected: [{ name: 'id', value: '42' }]
    },
    {
      name: 'match reports code-point offsets and unmatched captures',
      filter: 'match("(?<word>[a-z]+)([0-9]+)?"; "g")',
      input: '🙂 ab12 cd',
      expected: [
        { offset: 2, length: 4, string: 'ab12', captures: [
          { offset: 2, length: 2, string: 'ab', name: 'word' },
          { offset: 4, length: 2, string: '12', name: null }
        ] },
        { offset: 7, length: 2, string: 'cd', captures: [
          { offset: 7, length: 2, string: 'cd', name: 'word' },
          { offset: -1, length: 0, string: null, name: null }
        ] }
      ]
    },
    {
      name: 'gsub can build replacements from captures',
      filter: 'gsub("(?<word>[a-z]+)"; .word | ascii_upcase)',
      input: 'a-12-b',
      expected: ['A-12-B']
    },
    {
      name: 'scan and splits emit multiple results',
      filter: 'scan("[a-z]+"), splits(",")',
      input: 'ab,cd',
      expected: ['ab', 'cd', 'ab', 'cd']
    }
  ]
};
