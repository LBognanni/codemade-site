import { firstOf } from './evaluation-context.js';
import { indices } from './value-paths.js';
import {
  arrOnly,
  desc,
  fail,
  iterValues,
  needStr,
  setKey,
  short,
  tojson,
  tostr,
  type
} from './values.js';

function encodeBase64(s) {
  const by = new TextEncoder().encode(s);
  let bin = '';
  for (const b of by) bin += String.fromCharCode(b);
  return btoa(bin);
}
function decodeBase64(s) {
  let bin;
  try {
    bin = atob(s.replace(/=+$/, ''));
  } catch (e) {
    fail(`${short(s)} is not valid base64 data`);
  }
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
export function formatValue(name, v) {
  switch (name) {
    case 'text':
      return tostr(v);
    case 'json':
      return tojson(v);
    case 'html':
      return tostr(v).replace(
        /[<>&'"]/g,
        (c) =>
          ({
            '<': '&lt;',
            '>': '&gt;',
            '&': '&amp;',
            "'": '&apos;',
            '"': '&quot;'
          })[c]
      );
    case 'uri':
      return encodeURIComponent(tostr(v)).replace(
        /[!'()*]/g,
        (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()
      );
    case 'csv':
      return arrOnly(v, 'csv-formatted, only an array can be')
        .map((e) =>
          typeof e === 'number'
            ? tojson(e)
            : typeof e === 'string'
              ? '"' + e.replace(/"/g, '""') + '"'
              : typeof e === 'boolean'
                ? String(e)
                : e === null
                  ? ''
                  : fail(`${desc(e)} is not valid in a csv row`)
        )
        .join(',');
    case 'tsv':
      return arrOnly(v, 'tsv-formatted, only an array can be')
        .map((e) =>
          typeof e === 'string'
            ? e
                .replace(/\\/g, '\\\\')
                .replace(/\t/g, '\\t')
                .replace(/\n/g, '\\n')
                .replace(/\r/g, '\\r')
            : e === null
              ? ''
              : typeof e === 'object'
                ? fail(`${desc(e)} is not valid in a tsv row`)
                : tojson(e)
        )
        .join('\t');
    case 'sh': {
      const q = (e) =>
        typeof e === 'string'
          ? "'" + e.replace(/'/g, "'\\''") + "'"
          : typeof e === 'object' && e !== null
            ? fail(`${desc(e)} can not be escaped for shell`)
            : tojson(e);
      return Array.isArray(v) ? v.map(q).join(' ') : q(v);
    }
    case 'base64':
      return encodeBase64(tostr(v));
    case 'base64d':
      return decodeBase64(tostr(v));
  }
  fail(`${name} is not a valid format`);
}

function groupNames(pattern) {
  const names = [];
  let insideCharacterClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === '\\') {
      i++;
      continue;
    }
    if (insideCharacterClass) {
      if (char === ']') insideCharacterClass = false;
      continue;
    }
    if (char === '[') {
      insideCharacterClass = true;
      continue;
    }
    if (char === '(') {
      if (pattern[i + 1] !== '?') names.push(null);
      else if (
        pattern[i + 2] === '<' &&
        pattern[i + 3] !== '=' &&
        pattern[i + 3] !== '!'
      ) {
        const match = /^\(\?<([A-Za-z_][A-Za-z0-9_]*)>/.exec(pattern.slice(i));
        if (match) names.push(match[1]);
      }
    }
  }
  return names;
}
function compileRegex(patternInput, flags, forceG) {
  if (Array.isArray(patternInput)) {
    flags = patternInput[1] ?? flags;
    patternInput = patternInput[0];
  }
  needStr(
    patternInput,
    `${desc(patternInput)} cannot be matched, as it is not a string`
  );
  if (flags !== null && flags !== undefined) {
    needStr(flags, `${desc(flags)} is not a string`);
  }
  let pattern = patternInput,
    global = !!forceG,
    ignoreEmpty = false;
  const regexFlags = new Set(['d']);
  for (const flag of flags || '') {
    if (flag === 'g') global = true;
    else if (flag === 'i') regexFlags.add('i');
    else if (flag === 's') regexFlags.add('s');
    else if (flag === 'n') ignoreEmpty = true;
    else if (flag === 'x') {
      pattern = pattern
        .replace(/\\#/g, '\u0000')
        .replace(/#.*$/gm, '')
        .replace(/\s+/g, '')
        .replace(/\u0000/g, '\\#');
    } else if (flag === 'l' || flag === 'p') {
    } else fail(`${flags} is not a valid modifier string`);
  }
  if (global) regexFlags.add('g');
  let regex;
  try {
    regex = new RegExp(pattern, [...regexFlags].join(''));
  } catch (error) {
    fail(
      `${patternInput} (at offset 0) is not a valid regex: ${error.message}`
    );
  }
  return { regex, global, ignoreEmpty, names: groupNames(pattern) };
}
function matchRegex(input, pattern, flags, forceG) {
  needStr(input, `${desc(input)} cannot be matched, as it is not a string`);
  const compiled = compileRegex(pattern, flags, forceG);
  let matches = compiled.global
    ? [...input.matchAll(compiled.regex)]
    : [compiled.regex.exec(input)].filter(Boolean);
  if (compiled.ignoreEmpty)
    matches = matches.filter((match) => match[0].length);
  return { matches, names: compiled.names };
}
export const codePointLength = (s) => [...s].length;
function toMatch(input, match, names) {
  const offsetInCodePoints = (i) => codePointLength(input.slice(0, i));
  return {
    offset: offsetInCodePoints(match.index),
    length: codePointLength(match[0]),
    string: match[0],
    captures: names.map((name, j) => {
      const capture = match[j + 1],
        bounds = match.indices && match.indices[j + 1];
      return {
        offset: bounds ? offsetInCodePoints(bounds[0]) : -1,
        length: capture == null ? 0 : codePointLength(capture),
        string: capture == null ? null : capture,
        name
      };
    })
  };
}
const captureObject = (m, names) => {
  const o = {};
  names.forEach((n, j) => {
    if (n) setKey(o, n, m[j + 1] ?? null);
  });
  return o;
};
function regexSplit(input, pattern, flags) {
  const { matches } = matchRegex(input, pattern, flags, true);
  const parts = [];
  let start = 0;
  for (const match of matches) {
    parts.push(input.slice(start, match.index));
    start = match.index + match[0].length;
  }
  parts.push(input.slice(start));
  return parts;
}

export function defineTextBuiltins(
  defineBuiltin,
  defineValueBuiltin,
  evaluateNode
) {
  defineValueBuiltin('ascii_downcase/0', (input) =>
    needStr(input).replace(/[A-Z]/g, (c) => c.toLowerCase())
  );
  defineValueBuiltin('ascii_upcase/0', (input) =>
    needStr(input).replace(/[a-z]/g, (c) => c.toUpperCase())
  );
  defineValueBuiltin('ltrimstr/1', (input, s) =>
    typeof input === 'string' &&
    typeof s === 'string' &&
    s &&
    input.startsWith(s)
      ? input.slice(s.length)
      : input
  );
  defineValueBuiltin('rtrimstr/1', (input, s) =>
    typeof input === 'string' && typeof s === 'string' && s && input.endsWith(s)
      ? input.slice(0, -s.length)
      : input
  );
  defineValueBuiltin('startswith/1', (input, s) =>
    typeof input === 'string' && typeof s === 'string'
      ? input.startsWith(s)
      : fail('startswith() requires string inputs')
  );
  defineValueBuiltin('endswith/1', (input, s) =>
    typeof input === 'string' && typeof s === 'string'
      ? input.endsWith(s)
      : fail('endswith() requires string inputs')
  );
  defineValueBuiltin('trim/0', (input) =>
    needStr(input, `${desc(input)} trim input must be a string`).trim()
  );
  defineValueBuiltin('ltrim/0', (input) =>
    needStr(input, `${desc(input)} trim input must be a string`).trimStart()
  );
  defineValueBuiltin('rtrim/0', (input) =>
    needStr(input, `${desc(input)} trim input must be a string`).trimEnd()
  );
  defineValueBuiltin('explode/0', (input) =>
    [...needStr(input)].map((c) => c.codePointAt(0))
  );
  defineValueBuiltin('implode/0', (input) =>
    String.fromCodePoint(...arrOnly(input, 'imploded'))
  );
  defineValueBuiltin('split/1', (input, s) =>
    typeof input === 'string' && typeof s === 'string'
      ? input === ''
        ? []
        : input.split(s)
      : fail('split input and separator must be strings')
  );
  defineValueBuiltin('split/2', (input, re, fl) => regexSplit(input, re, fl));
  defineBuiltin('splits/1', function* (input, [r], env) {
    for (const re of evaluateNode(r, input, env)) {
      yield* regexSplit(input, re, null);
    }
  });
  defineBuiltin('splits/2', function* (input, [r, f], env) {
    for (const re of evaluateNode(r, input, env)) {
      for (const fl of evaluateNode(f, input, env)) {
        yield* regexSplit(input, re, fl);
      }
    }
  });
  defineValueBuiltin('join/1', (input, s) =>
    iterValues(input)
      .map((v) =>
        v === null
          ? ''
          : typeof v === 'string'
            ? v
            : typeof v === 'number' || typeof v === 'boolean'
              ? tojson(v)
              : fail(`Cannot join with ${type(v)}`)
      )
      .join(needStr(s))
  );
  defineValueBuiltin('indices/1', indices);
  defineValueBuiltin('index/1', (input, i) => {
    const r = indices(input, i);
    return r && r.length ? r[0] : null;
  });
  defineValueBuiltin('rindex/1', (input, i) => {
    const r = indices(input, i);
    return r && r.length ? r[r.length - 1] : null;
  });
  defineValueBuiltin(
    'test/1',
    (input, pattern) => matchRegex(input, pattern, null).matches.length > 0
  );
  defineValueBuiltin(
    'test/2',
    (input, pattern, flags) =>
      matchRegex(input, pattern, flags).matches.length > 0
  );
  const matchResults = function* (input, pattern, flags) {
    const { matches, names } = matchRegex(input, pattern, flags);
    for (const match of matches) yield toMatch(input, match, names);
  };
  const captureResults = function* (input, pattern, flags) {
    const { matches, names } = matchRegex(input, pattern, flags);
    for (const match of matches) yield captureObject(match, names);
  };
  const scanResults = function* (input, pattern, flags) {
    const { matches } = matchRegex(input, pattern, flags, true);
    for (const match of matches) {
      yield match.length > 1
        ? match.slice(1).map((capture) => capture ?? null)
        : match[0];
    }
  };
  for (const [n, g] of [
    ['match', matchResults],
    ['capture', captureResults],
    ['scan', scanResults]
  ]) {
    defineBuiltin(n + '/1', function* (input, [r], env) {
      for (const re of evaluateNode(r, input, env)) yield* g(input, re, null);
    });
    defineBuiltin(n + '/2', function* (input, [r, f], env) {
      for (const re of evaluateNode(r, input, env)) {
        for (const fl of evaluateNode(f, input, env)) yield* g(input, re, fl);
      }
    });
  }
  function* replaceMatches(
    input,
    [patternFilter, replacementFilter, flagsFilter],
    env,
    global
  ) {
    needStr(input, `${desc(input)} cannot be matched, as it is not a string`);
    for (const pattern of evaluateNode(patternFilter, input, env)) {
      for (const flags of flagsFilter
        ? evaluateNode(flagsFilter, input, env)
        : [null]) {
        const { matches, names } = matchRegex(
          input,
          pattern,
          (flags || '') + (global ? 'g' : '')
        );
        let output = '',
          start = 0;
        for (const match of matches) {
          const result = firstOf(
            evaluateNode(replacementFilter, captureObject(match, names), env)
          );
          const replacement = result ? result.v : '';
          if (typeof replacement !== 'string') {
            fail(`${desc(replacement)} cannot be added to a string`);
          }
          output += input.slice(start, match.index) + replacement;
          start = match.index + match[0].length;
        }
        yield output + input.slice(start);
      }
    }
  }
  defineBuiltin('sub/2', function* (input, a, env) {
    yield* replaceMatches(input, a, env, false);
  });
  defineBuiltin('sub/3', function* (input, a, env) {
    yield* replaceMatches(input, a, env, false);
  });
  defineBuiltin('gsub/2', function* (input, a, env) {
    yield* replaceMatches(input, a, env, true);
  });
  defineBuiltin('gsub/3', function* (input, a, env) {
    yield* replaceMatches(input, a, env, true);
  });
}
