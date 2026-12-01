import { createBuiltins } from './builtins.js';
import { createEnvironment, firstOf, tick } from './evaluation-context.js';
import { formatValue } from './text.js';
import {
  delpaths,
  getpath,
  index,
  recurse,
  setpath,
  slice,
  walkPaths
} from './value-paths.js';
import {
  applyBinaryOperator,
  desc,
  fail,
  isObject,
  iterValues,
  JqError,
  setKey,
  short,
  tostr,
  truthy,
  type
} from './values.js';

const builtins = createBuiltins({ evaluateNode, paths, update });

export function hasBuiltin(name, arity) {
  return Boolean(builtins[name + '/' + arity]);
}

function bind(pattern, value, env, input) {
  const scope = Object.create(env);
  bindInto(pattern, value, scope, input);
  return scope;
}
function bindInto(pattern, value, scope, input) {
  if (pattern.v !== undefined) {
    scope[pattern.v] = value;
    return;
  }
  if (pattern.arr) {
    if (value !== null && !Array.isArray(value)) {
      fail(`Cannot index ${type(value)} with number`);
    }
    pattern.arr.forEach((element, i) =>
      bindInto(element, value === null ? null : index(value, i), scope, input)
    );
    return;
  }
  for (const entry of pattern.obj) {
    let key;
    for (const candidate of evaluateNode(entry.k, input, scope)) {
      key = candidate;
      break;
    }
    if (typeof key !== 'string') {
      fail(`Cannot index ${type(value)} with ${type(key)}`);
    }
    const propertyValue = value === null ? null : index(value, key);
    if (entry.bindVar !== undefined) scope[entry.bindVar] = propertyValue;
    if (entry.p) bindInto(entry.p, propertyValue, scope, input);
  }
}
function* buildString(parts, index, prefix, input, env, format) {
  if (index === parts.length) {
    yield prefix;
    return;
  }
  const part = parts[index];
  if (typeof part === 'string') {
    yield* buildString(parts, index + 1, prefix + part, input, env, format);
    return;
  }
  for (const value of evaluateNode(part, input, env)) {
    yield* buildString(
      parts,
      index + 1,
      prefix + (format ? formatValue(format, value) : tostr(value)),
      input,
      env,
      format
    );
  }
}
function* buildObject(entries, index, object, input, env) {
  if (index === entries.length) {
    yield object;
    return;
  }
  const entry = entries[index];
  for (const key of evaluateNode(entry.k, input, env)) {
    if (typeof key !== 'string') {
      fail(`Object keys must be strings, got ${desc(key)}`);
    }
    for (const value of evaluateNode(entry.v, input, env)) {
      yield* buildObject(
        entries,
        index + 1,
        setKey({ ...object }, key, value),
        input,
        env
      );
    }
  }
}

function update(input, target, filter, env) {
  let result = input;
  const deletions = [];
  for (const [path] of [...paths(target, input, env)]) {
    const output = firstOf(evaluateNode(filter, getpath(result, path), env));
    if (output) result = setpath(result, path, 0, output.v);
    else {
      deletions.push(path);
    }
  }
  // Keep array indices stable while the update filter visits the selected paths.
  return delpaths(result, deletions);
}
// Filters produce streams. Yield incrementally so consumers such as first and
// limit can stop before evaluating the rest of a filter.
function* evaluateNode(node, input, env) {
  tick(env);
  switch (node.k) {
    case 'id':
      yield input;
      return;
    case 'lit':
      yield node.v;
      return;
    case 'recurse':
      yield* recurse(input, env);
      return;
    case 'pipe':
      for (const result of evaluateNode(node.l, input, env)) {
        yield* evaluateNode(node.r, result, env);
      }
      return;
    case 'comma':
      yield* evaluateNode(node.l, input, env);
      yield* evaluateNode(node.r, input, env);
      return;
    case 'index':
      for (const key of evaluateNode(node.key, input, env)) {
        for (const target of evaluateNode(node.t, input, env)) {
          yield index(target, key);
        }
      }
      return;
    case 'slice': {
      const ends = node.to ? evaluateNode(node.to, input, env) : [null];
      for (const end of ends) {
        const starts = node.from ? evaluateNode(node.from, input, env) : [null];
        for (const start of starts) {
          for (const target of evaluateNode(node.t, input, env)) {
            yield slice(target, start, end);
          }
        }
      }
      return;
    }
    case 'iter':
      for (const target of evaluateNode(node.t, input, env)) {
        yield* iterValues(target);
      }
      return;
    case 'try':
      try {
        for (const value of evaluateNode(node.body, input, env)) yield value;
      } catch (error) {
        if (!(error instanceof JqError)) throw error;
        if (node.c) yield* evaluateNode(node.c, error.value, env);
      }
      return;
    case 'var':
      if (!(node.name in env)) fail(`$${node.name} is not defined`);
      yield env[node.name];
      return;
    case 'arr':
      yield node.e ? [...evaluateNode(node.e, input, env)] : [];
      return;
    case 'obj':
      yield* buildObject(node.entries, 0, {}, input, env);
      return;
    case 'str':
      yield* buildString(node.parts, 0, '', input, env, node.f);
      return;
    case 'fmt':
      yield formatValue(node.f, input);
      return;
    case 'neg':
      for (const value of evaluateNode(node.e, input, env)) {
        if (typeof value !== 'number') fail(`${desc(value)} cannot be negated`);
        yield -value;
      }
      return;
    case 'bin':
      for (const right of evaluateNode(node.r, input, env)) {
        for (const left of evaluateNode(node.l, input, env)) {
          yield applyBinaryOperator(node.op, left, right);
        }
      }
      return;
    case 'or':
      for (const l of evaluateNode(node.l, input, env)) {
        if (truthy(l)) yield true;
        else {
          for (const r of evaluateNode(node.r, input, env)) yield truthy(r);
        }
      }
      return;
    case 'and':
      for (const l of evaluateNode(node.l, input, env)) {
        if (!truthy(l)) yield false;
        else {
          for (const r of evaluateNode(node.r, input, env)) yield truthy(r);
        }
      }
      return;
    case 'alt': {
      let found = false;
      for (const value of evaluateNode(node.l, input, env)) {
        if (truthy(value)) {
          found = true;
          yield value;
        }
      }
      if (!found) yield* evaluateNode(node.r, input, env);
      return;
    }
    case 'if':
      for (const c of evaluateNode(node.c, input, env)) {
        if (truthy(c)) yield* evaluateNode(node.t, input, env);
        else if (node.e) yield* evaluateNode(node.e, input, env);
        else {
          yield input;
        }
      }
      return;
    case 'as':
      for (const value of evaluateNode(node.src, input, env)) {
        const scope = bind(node.pat, value, env, input);
        yield* evaluateNode(node.body, input, scope);
      }
      return;
    case 'reduce':
      for (let accumulator of evaluateNode(node.init, input, env)) {
        for (const value of evaluateNode(node.src, input, env)) {
          const scope = bind(node.pat, value, env, input);
          let last = null;
          for (const result of evaluateNode(node.upd, accumulator, scope)) {
            last = result;
          }
          accumulator = last;
        }
        yield accumulator;
      }
      return;
    case 'foreach':
      for (let accumulator of evaluateNode(node.init, input, env)) {
        for (const value of evaluateNode(node.src, input, env)) {
          const scope = bind(node.pat, value, env, input);
          for (const result of evaluateNode(node.upd, accumulator, scope)) {
            accumulator = result;
            if (node.ext) yield* evaluateNode(node.ext, result, scope);
            else {
              yield result;
            }
          }
        }
      }
      return;
    case 'assign': {
      if (node.op === '|=') {
        yield update(input, node.l, node.r, env);
        return;
      }
      for (const rightValue of evaluateNode(node.r, input, env)) {
        let result = input;
        for (const [path] of [...paths(node.l, input, env)]) {
          const oldValue = getpath(result, path);
          let newValue = rightValue;
          if (node.op === '//=') {
            if (truthy(oldValue)) newValue = oldValue;
          } else if (node.op !== '=') {
            newValue = applyBinaryOperator(
              node.op.slice(0, -1),
              oldValue,
              rightValue
            );
          }
          result = setpath(result, path, 0, newValue);
        }
        yield result;
      }
      return;
    }
    case 'call':
      yield* builtins[node.name + '/' + node.args.length](
        input,
        node.args,
        env
      );
      return;
  }
  throw new Error('internal: unknown node ' + node.k);
}
function invalidPath(node, input, env) {
  const result = firstOf(evaluateNode(node, input, env));
  fail(
    `Invalid path expression with result ${result ? short(result.v) : '(none)'}`
  );
}
// Tracking each result's path lets assignment and deletion locate it in the input.
function* paths(node, input, env) {
  tick(env);
  switch (node.k) {
    case 'id':
      yield [[], input];
      return;
    case 'recurse':
      yield* walkPaths(input, [], env);
      return;
    case 'pipe':
      for (const [parentPath, parent] of paths(node.l, input, env)) {
        for (const [relativePath, value] of paths(node.r, parent, env)) {
          yield [parentPath.concat(relativePath), value];
        }
      }
      return;
    case 'comma':
      yield* paths(node.l, input, env);
      yield* paths(node.r, input, env);
      return;
    case 'index':
      for (const key of evaluateNode(node.key, input, env)) {
        for (const [path, target] of paths(node.t, input, env)) {
          yield [[...path, key], target === null ? null : index(target, key)];
        }
      }
      return;
    case 'slice': {
      const ends = node.to ? evaluateNode(node.to, input, env) : [null];
      for (const end of ends) {
        const starts = node.from ? evaluateNode(node.from, input, env) : [null];
        for (const start of starts) {
          for (const [path, target] of paths(node.t, input, env)) {
            yield [[...path, { start, end }], slice(target, start, end)];
          }
        }
      }
      return;
    }
    case 'iter':
      for (const [p, target] of paths(node.t, input, env)) {
        if (Array.isArray(target)) {
          for (let i = 0; i < target.length; i++) yield [[...p, i], target[i]];
        } else if (isObject(target)) {
          for (const key of Object.keys(target)) {
            yield [[...p, key], target[key]];
          }
        } else if (target !== null) fail(`Cannot iterate over ${desc(target)}`);
      }
      return;
    case 'try':
      try {
        for (const e of paths(node.body, input, env)) yield e;
      } catch (e) {
        if (!(e instanceof JqError)) throw e;
        if (node.c) yield* evaluateNode(node.c, e.value, env);
      }
      return;
    case 'if':
      for (const c of evaluateNode(node.c, input, env)) {
        if (truthy(c)) yield* paths(node.t, input, env);
        else if (node.e) yield* paths(node.e, input, env);
        else {
          yield [[], input];
        }
      }
      return;
    case 'alt': {
      let found = false;
      for (const entry of paths(node.l, input, env)) {
        if (truthy(entry[1])) {
          found = true;
          yield entry;
        }
      }
      if (!found) yield* paths(node.r, input, env);
      return;
    }
    case 'as':
      for (const v of evaluateNode(node.src, input, env)) {
        yield* paths(node.body, input, bind(node.pat, v, env, input));
      }
      return;
    case 'lit':
      if (node.v === null) {
        yield [[], null];
        return;
      }
      break;
    case 'call': {
      const args = node.args;
      switch (node.name + '/' + args.length) {
        case 'empty/0':
          return;
        case 'error/0':
        case 'error/1':
          yield* evaluateNode(node, input, env);
          return;
        case 'select/1':
          for (const r of evaluateNode(args[0], input, env)) {
            if (truthy(r)) yield [[], input];
          }
          return;
        case 'recurse/0':
          yield* walkPaths(input, [], env);
          return;
        case 'recurse/1': {
          const go = function* (p, v) {
            yield [p, v];
            for (const [q, w] of paths(args[0], v, env)) {
              yield* go(p.concat(q), w);
            }
          };
          yield* go([], input);
          return;
        }
        case 'first/0':
          yield [[0], index(input, 0)];
          return;
        case 'last/0':
          yield [[-1], index(input, -1)];
          return;
        case 'first/1':
          for (const e of paths(args[0], input, env)) {
            yield e;
            return;
          }
          return;
        case 'last/1': {
          let l = null;
          for (const e of paths(args[0], input, env)) l = e;
          if (l) yield l;
          return;
        }
        case 'limit/2':
          for (const n of evaluateNode(args[0], input, env)) {
            if (n <= 0) continue;
            let c = 0;
            for (const e of paths(args[1], input, env)) {
              yield e;
              if (++c >= n) break;
            }
          }
          return;
        case 'getpath/1':
          for (const p of evaluateNode(args[0], input, env)) {
            let v = null;
            try {
              v = getpath(input, p);
            } catch (e) {}
            yield [p, v];
          }
          return;
        case 'paths/0':
        case 'paths/1':
        case 'leaf_paths/0':
          break;
      }
    }
  }
  invalidPath(node, input, env);
}

export function* evaluate(ast, inputs) {
  const env = createEnvironment();
  for (const input of inputs) yield* evaluateNode(ast, input, env);
}
