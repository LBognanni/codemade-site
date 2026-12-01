import { hasBuiltin } from './evaluator.js';
import { lex } from './lexer.js';

const ASSIGNMENT_OPERATORS = new Set([
  '=',
  '|=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '//='
]);
const COMPARISON_OPERATORS = new Set(['==', '!=', '<', '<=', '>', '>=']);
const KEYWORDS = new Set([
  'if',
  'then',
  'elif',
  'else',
  'end',
  'as',
  'reduce',
  'foreach',
  'try',
  'catch',
  'and',
  'or',
  'def',
  'label',
  'import',
  'include'
]);

function tokenText(token) {
  switch (token.t) {
    case 'field':
      return '.' + token.v;
    case 'var':
      return '$' + token.v;
    case 'fmt':
      return '@' + token.v;
    case 'str':
      return 'a string';
    default:
      return String(token.v);
  }
}

const stringNode = (token) =>
  token.parts.every((part) => typeof part === 'string')
    ? { k: 'lit', v: token.parts.join('') }
    : { k: 'str', parts: token.parts };

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.position = 0;
  }
  peek() {
    return this.tokens[this.position];
  }
  next() {
    return this.tokens[this.position++];
  }
  isToken(kind) {
    const token = this.tokens[this.position];
    return !!token && token.t === kind;
  }
  isOperator(operator) {
    const token = this.tokens[this.position];
    return !!token && token.t === 'op' && token.v === operator;
  }
  isKeyword(keyword) {
    const token = this.tokens[this.position];
    return !!token && token.t === 'id' && token.v === keyword;
  }
  consumeOperator(operator) {
    if (!this.isOperator(operator)) return false;
    this.position++;
    return true;
  }
  expectOperator(operator) {
    if (!this.consumeOperator(operator))
      this.syntaxError(`expected "${operator}"`);
  }
  expectKeyword(keyword) {
    if (!this.isKeyword(keyword)) this.syntaxError(`expected "${keyword}"`);
    this.position++;
  }
  syntaxError(message) {
    const token = this.peek();
    throw new SyntaxError(
      (message || 'unexpected token') +
        (token ? ` near "${tokenText(token)}"` : ' at end of filter')
    );
  }
  // Each precedence level delegates to the next tighter one.
  pipe() {
    const left = this.comma();
    if (this.isOperator('|')) {
      this.position++;
      return { k: 'pipe', l: left, r: this.pipe() };
    }
    return left;
  }
  comma() {
    let left = this.alt();
    while (this.isOperator(',')) {
      this.position++;
      left = { k: 'comma', l: left, r: this.alt() };
    }
    return left;
  }
  alt() {
    const left = this.assign();
    if (this.isOperator('//')) {
      this.position++;
      return { k: 'alt', l: left, r: this.alt() };
    }
    return left;
  }
  assign() {
    const left = this.or();
    const token = this.peek();
    if (token && token.t === 'op' && ASSIGNMENT_OPERATORS.has(token.v)) {
      this.position++;
      return { k: 'assign', op: token.v, l: left, r: this.or() };
    }
    return left;
  }
  or() {
    let left = this.and();
    while (this.isKeyword('or')) {
      this.position++;
      left = { k: 'or', l: left, r: this.and() };
    }
    return left;
  }
  and() {
    let left = this.comparison();
    while (this.isKeyword('and')) {
      this.position++;
      left = { k: 'and', l: left, r: this.comparison() };
    }
    return left;
  }
  comparison() {
    const left = this.add();
    const token = this.peek();
    if (token && token.t === 'op' && COMPARISON_OPERATORS.has(token.v)) {
      this.position++;
      return { k: 'bin', op: token.v, l: left, r: this.add() };
    }
    return left;
  }
  add() {
    let left = this.multiply();
    while (this.isOperator('+') || this.isOperator('-')) {
      const op = this.next().v;
      left = { k: 'bin', op, l: left, r: this.multiply() };
    }
    return left;
  }
  multiply() {
    let left = this.unary();
    while (
      this.isOperator('*') ||
      this.isOperator('/') ||
      this.isOperator('%')
    ) {
      const op = this.next().v;
      left = { k: 'bin', op, l: left, r: this.unary() };
    }
    return left;
  }
  unary() {
    if (this.isOperator('-')) {
      this.position++;
      return { k: 'neg', e: this.postfix() };
    }
    return this.postfix();
  }
  postfix(stopBeforeAs) {
    let expression = this.primary();
    for (;;) {
      if (this.isToken('field')) {
        expression = {
          k: 'index',
          t: expression,
          key: { k: 'lit', v: this.next().v }
        };
        continue;
      }
      if (this.isOperator('.')) {
        const nextToken = this.tokens[this.position + 1];
        if (nextToken && nextToken.t === 'str') {
          this.position += 2;
          expression = {
            k: 'index',
            t: expression,
            key: stringNode(nextToken)
          };
          continue;
        }
        if (nextToken && nextToken.t === 'op' && nextToken.v === '[') {
          this.position++;
          continue;
        }
        break;
      }
      if (this.isOperator('[')) {
        expression = this.bracket(expression);
        continue;
      }
      if (this.isOperator('?')) {
        this.position++;
        expression = { k: 'try', body: expression };
        continue;
      }
      break;
    }
    if (!stopBeforeAs && this.isKeyword('as')) {
      this.position++;
      const pattern = this.pattern();
      this.expectOperator('|');
      return { k: 'as', src: expression, pat: pattern, body: this.pipe() };
    }
    return expression;
  }
  bracket(target) {
    this.expectOperator('[');
    if (this.isOperator(']')) {
      this.position++;
      return { k: 'iter', t: target };
    }
    if (this.isOperator(':')) {
      this.position++;
      const to = this.pipe();
      this.expectOperator(']');
      return { k: 'slice', t: target, from: null, to };
    }
    const indexOrStart = this.pipe();
    if (this.isOperator(':')) {
      this.position++;
      const to = this.isOperator(']') ? null : this.pipe();
      this.expectOperator(']');
      return { k: 'slice', t: target, from: indexOrStart, to };
    }
    this.expectOperator(']');
    return { k: 'index', t: target, key: indexOrStart };
  }
  pattern() {
    if (this.isToken('var')) return { v: this.next().v };
    if (this.isOperator('[')) {
      this.position++;
      const elements = [];
      do {
        elements.push(this.pattern());
      } while (this.consumeOperator(','));
      this.expectOperator(']');
      return { arr: elements };
    }
    if (this.isOperator('{')) {
      this.position++;
      const entries = [];
      do {
        if (this.isToken('var')) {
          const name = this.next().v;
          const entry = { k: { k: 'lit', v: name }, bindVar: name };
          if (this.isOperator(':')) {
            this.position++;
            entry.p = this.pattern();
          }
          entries.push(entry);
          continue;
        }
        let key;
        if (this.isToken('id')) key = { k: 'lit', v: this.next().v };
        else if (this.isToken('str')) key = stringNode(this.next());
        else if (this.isOperator('(')) {
          this.position++;
          key = this.pipe();
          this.expectOperator(')');
        } else this.syntaxError('bad object pattern');
        this.expectOperator(':');
        entries.push({ k: key, p: this.pattern() });
      } while (this.consumeOperator(','));
      this.expectOperator('}');
      return { obj: entries };
    }
    this.syntaxError('expected $name or a destructuring pattern after "as"');
  }
  primary() {
    const token = this.next();
    if (!token) {
      this.position--;
      this.syntaxError('incomplete filter,');
    }
    switch (token.t) {
      case 'num':
        return { k: 'lit', v: token.v };
      case 'str':
        return stringNode(token);
      case 'fmt':
        if (this.isToken('str')) {
          return { k: 'str', parts: this.next().parts, f: token.v };
        }
        return { k: 'fmt', f: token.v };
      case 'field':
        return { k: 'index', t: { k: 'id' }, key: { k: 'lit', v: token.v } };
      case 'var':
        return { k: 'var', name: token.v };
      case 'op':
        if (token.v === '.') {
          if (this.isToken('str')) {
            return { k: 'index', t: { k: 'id' }, key: stringNode(this.next()) };
          }
          return { k: 'id' };
        }
        if (token.v === '..') return { k: 'recurse' };
        if (token.v === '(') {
          const expression = this.pipe();
          this.expectOperator(')');
          return expression;
        }
        if (token.v === '[') {
          if (this.isOperator(']')) {
            this.position++;
            return { k: 'arr', e: null };
          }
          const expression = this.pipe();
          this.expectOperator(']');
          return { k: 'arr', e: expression };
        }
        if (token.v === '{') return this.object();
        break;
      case 'id':
        return this.identifier(token.v);
    }
    this.position--;
    this.syntaxError();
  }
  identifier(name) {
    switch (name) {
      case 'true':
        return { k: 'lit', v: true };
      case 'false':
        return { k: 'lit', v: false };
      case 'null':
        return { k: 'lit', v: null };
      case 'if': {
        const condition = this.pipe();
        this.expectKeyword('then');
        const thenBranch = this.pipe();
        return { k: 'if', c: condition, t: thenBranch, e: this.ifTail() };
      }
      case 'try': {
        const body = this.postfix(true);
        let handler = null;
        if (this.isKeyword('catch')) {
          this.position++;
          handler = this.postfix(true);
        }
        return { k: 'try', body, c: handler };
      }
      case 'reduce': {
        const source = this.postfix(true);
        this.expectKeyword('as');
        const pattern = this.pattern();
        this.expectOperator('(');
        const initial = this.pipe();
        this.expectOperator(';');
        const update = this.pipe();
        this.expectOperator(')');
        return {
          k: 'reduce',
          src: source,
          pat: pattern,
          init: initial,
          upd: update
        };
      }
      case 'foreach': {
        const source = this.postfix(true);
        this.expectKeyword('as');
        const pattern = this.pattern();
        this.expectOperator('(');
        const initial = this.pipe();
        this.expectOperator(';');
        const update = this.pipe();
        let extract = null;
        if (this.isOperator(';')) {
          this.position++;
          extract = this.pipe();
        }
        this.expectOperator(')');
        return {
          k: 'foreach',
          src: source,
          pat: pattern,
          init: initial,
          upd: update,
          ext: extract
        };
      }
      case 'def':
      case 'label':
      case 'import':
      case 'include':
        this.position--;
        throw new SyntaxError(`"${name}" isn't supported in webjq`);
    }
    if (KEYWORDS.has(name)) {
      this.position--;
      this.syntaxError();
    }
    const args = [];
    if (this.isOperator('(')) {
      this.position++;
      do {
        args.push(this.pipe());
      } while (this.consumeOperator(';'));
      this.expectOperator(')');
    }
    if (!hasBuiltin(name, args.length)) {
      throw new SyntaxError(`${name}/${args.length} is not defined`);
    }
    return { k: 'call', name, args };
  }
  ifTail() {
    if (this.isKeyword('elif')) {
      this.position++;
      const condition = this.pipe();
      this.expectKeyword('then');
      const thenBranch = this.pipe();
      return { k: 'if', c: condition, t: thenBranch, e: this.ifTail() };
    }
    if (this.isKeyword('else')) {
      this.position++;
      const elseBranch = this.pipe();
      this.expectKeyword('end');
      return elseBranch;
    }
    this.expectKeyword('end');
    return null;
  }
  object() {
    const entries = [];
    if (this.isOperator('}')) {
      this.position++;
      return { k: 'obj', entries };
    }
    do {
      const token = this.next();
      let key,
        value = null;
      if (token && token.t === 'var') {
        key = { k: 'lit', v: token.v };
        value = { k: 'var', name: token.v };
      } else if (token && token.t === 'id') {
        key = { k: 'lit', v: token.v };
      } else if (token && token.t === 'str') key = stringNode(token);
      else if (token && token.t === 'fmt' && this.isToken('str')) {
        key = { k: 'str', parts: this.next().parts, f: token.v };
      } else if (token && token.t === 'op' && token.v === '(') {
        key = this.pipe();
        this.expectOperator(')');
      } else {
        this.position--;
        this.syntaxError('bad object key');
      }
      if (this.isOperator(':')) {
        this.position++;
        value = this.objectValue();
      } else if (!value) {
        if (token.t === 'op')
          this.syntaxError('expected ":" after computed key');
        value = { k: 'index', t: { k: 'id' }, key };
      }
      entries.push({ k: key, v: value });
    } while (this.consumeOperator(','));
    this.expectOperator('}');
    return { k: 'obj', entries };
  }
  objectValue() {
    let left = this.alt();
    while (this.isOperator('|')) {
      this.position++;
      left = { k: 'pipe', l: left, r: this.alt() };
    }
    return left;
  }
}
export function parse(source) {
  const parser = new Parser(lex(source, parse));
  if (!parser.tokens.length) return { k: 'id' };
  const ast = parser.pipe();
  if (parser.position < parser.tokens.length) parser.syntaxError();
  return ast;
}
