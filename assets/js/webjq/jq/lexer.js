import { hasOwn } from './values.js';

const OPERATORS = [
  '//=',
  '|=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '==',
  '!=',
  '<=',
  '>=',
  '//',
  '..',
  '|',
  ',',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ':',
  ';',
  '?',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '=',
  '.'
];

const IDENTIFIER_CHAR = /[A-Za-z0-9_]/,
  IDENTIFIER_START = /[A-Za-z_]/;
function lexString(source, start, parseInterpolation) {
  const parts = [];
  let literal = '',
    cursor = start + 1;
  const length = source.length;
  const escapes = {
    n: '\n',
    t: '\t',
    r: '\r',
    b: '\b',
    f: '\f',
    '"': '"',
    '\\': '\\',
    '/': '/'
  };
  while (cursor < length) {
    const char = source[cursor];
    if (char === '"') {
      if (literal || !parts.length) parts.push(literal);
      return { parts, end: cursor + 1 };
    }
    if (char === '\\') {
      const escape = source[cursor + 1];
      if (escape === '(') {
        let depth = 1,
          end = cursor + 2;
        while (end < length && depth > 0) {
          const innerChar = source[end];
          if (innerChar === '"') {
            end = lexString(source, end, parseInterpolation).end;
            continue;
          }
          if (innerChar === '(') depth++;
          else if (innerChar === ')') depth--;
          end++;
        }
        if (depth) throw new SyntaxError('unterminated string interpolation');
        if (literal) parts.push(literal);
        literal = '';
        parts.push(parseInterpolation(source.slice(cursor + 2, end - 1)));
        cursor = end;
        continue;
      }
      if (escape !== undefined && hasOwn(escapes, escape)) {
        literal += escapes[escape];
        cursor += 2;
        continue;
      }
      if (escape === 'u') {
        const hex = source.slice(cursor + 2, cursor + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
          throw new SyntaxError('invalid \\u escape');
        }
        literal += String.fromCharCode(parseInt(hex, 16));
        cursor += 6;
        continue;
      }
      throw new SyntaxError(`invalid escape "\\${escape ?? ''}" in string`);
    }
    literal += char;
    cursor++;
  }
  throw new SyntaxError('unterminated string');
}
export function lex(source, parseInterpolation) {
  const tokens = [];
  let cursor = 0;
  const length = source.length;
  const identifierEnd = (start) => {
    let end = start;
    while (end < length && IDENTIFIER_CHAR.test(source[end])) end++;
    return end;
  };
  while (cursor < length) {
    const char = source[cursor];
    if (/\s/.test(char)) {
      cursor++;
      continue;
    }
    if (char === '#') {
      while (cursor < length && source[cursor] !== '\n') cursor++;
      continue;
    }
    if (char === '"') {
      const string = lexString(source, cursor, parseInterpolation);
      tokens.push({ t: 'str', parts: string.parts });
      cursor = string.end;
      continue;
    }
    if (
      /[0-9]/.test(char) ||
      (char === '.' && /[0-9]/.test(source[cursor + 1] || ''))
    ) {
      const match = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(
        source.slice(cursor)
      );
      tokens.push({ t: 'num', v: Number(match[0]) });
      cursor += match[0].length;
      continue;
    }
    if (char === '.' && IDENTIFIER_START.test(source[cursor + 1] || '')) {
      const end = identifierEnd(cursor + 1);
      tokens.push({ t: 'field', v: source.slice(cursor + 1, end) });
      cursor = end;
      continue;
    }
    if (char === '$' && IDENTIFIER_START.test(source[cursor + 1] || '')) {
      const end = identifierEnd(cursor + 1);
      tokens.push({ t: 'var', v: source.slice(cursor + 1, end) });
      cursor = end;
      continue;
    }
    if (char === '@' && /[A-Za-z]/.test(source[cursor + 1] || '')) {
      const end = identifierEnd(cursor + 1);
      tokens.push({ t: 'fmt', v: source.slice(cursor + 1, end) });
      cursor = end;
      continue;
    }
    if (IDENTIFIER_START.test(char)) {
      const end = identifierEnd(cursor);
      tokens.push({ t: 'id', v: source.slice(cursor, end) });
      cursor = end;
      continue;
    }
    const op = OPERATORS.find((operator) =>
      source.startsWith(operator, cursor)
    );
    if (op) {
      tokens.push({ t: 'op', v: op });
      cursor += op.length;
      continue;
    }
    throw new SyntaxError(`unexpected character "${char}"`);
  }
  return tokens;
}
