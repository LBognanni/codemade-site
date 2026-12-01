import { firstOf, tick } from './evaluation-context.js';
import { codePointLength, defineTextBuiltins } from './text.js';
import {
  delpaths,
  getpath,
  index,
  recurse,
  setpath,
  walkPaths
} from './value-paths.js';
import {
  arrOnly,
  compare,
  contains,
  desc,
  fail,
  flatten,
  hasOwn,
  isObject,
  iterValues,
  JqError,
  needNum,
  needStr,
  plus,
  setKey,
  short,
  tojson,
  tostr,
  truthy,
  type
} from './values.js';

export function createBuiltins({ evaluateNode, paths, update }) {
  const builtins = {};
  const defineBuiltin = (signature, filter) => {
    builtins[signature] = filter;
  };
  // Value-based builtins receive each combination of evaluated arguments.
  // Stream-based builtins receive the argument nodes and decide when to run them.
  const defineValueBuiltin = (signature, getValue) => {
    builtins[signature] = function* (input, args, env) {
      for (const values of argumentCombinations(args, input, env)) {
        yield getValue(input, ...values);
      }
    };
  };
  const defineTypeFilter = (name, predicate) =>
    defineBuiltin(name + '/0', function* (input) {
      if (predicate(input)) yield input;
    });

  function* argumentCombinations(args, input, env, index = 0, values = []) {
    if (index === args.length) {
      yield values;
      return;
    }
    for (const value of evaluateNode(args[index], input, env)) {
      yield* argumentCombinations(args, input, env, index + 1, [
        ...values,
        value
      ]);
    }
  }

  defineBuiltin('empty/0', function* () {});
  defineBuiltin('error/0', function* (input) {
    throw new JqError(input);
  });
  defineValueBuiltin('error/1', (input, m) => {
    throw new JqError(m);
  });
  defineValueBuiltin('not/0', (input) => !truthy(input));
  defineValueBuiltin('length/0', (input) =>
    input === null
      ? 0
      : typeof input === 'boolean'
        ? fail(`boolean (${input}) has no length`)
        : typeof input === 'number'
          ? Math.abs(input)
          : typeof input === 'string'
            ? codePointLength(input)
            : Array.isArray(input)
              ? input.length
              : Object.keys(input).length
  );
  defineValueBuiltin(
    'utf8bytelength/0',
    (input) =>
      new TextEncoder().encode(
        needStr(input, `${desc(input)} only strings have UTF-8 byte length`)
      ).length
  );
  defineValueBuiltin('keys/0', (input) =>
    isObject(input)
      ? Object.keys(input).sort()
      : Array.isArray(input)
        ? input.map((_, i) => i)
        : fail(`${desc(input)} has no keys`)
  );
  defineValueBuiltin('keys_unsorted/0', (input) =>
    isObject(input)
      ? Object.keys(input)
      : Array.isArray(input)
        ? input.map((_, i) => i)
        : fail(`${desc(input)} has no keys`)
  );
  const hasKey = (input, k) =>
    isObject(input) && typeof k === 'string'
      ? hasOwn(input, k)
      : Array.isArray(input) && typeof k === 'number'
        ? k >= 0 && k < input.length
        : fail(`Cannot check whether ${type(input)} has a ${type(k)} key`);
  defineValueBuiltin('has/1', hasKey);
  defineValueBuiltin('in/1', (input, o) => hasKey(o, input));
  defineValueBuiltin('contains/1', (input, b) => contains(input, b));
  defineValueBuiltin('inside/1', (input, b) => contains(b, input));
  defineValueBuiltin('add/0', (input) =>
    (input === null ? [] : iterValues(input)).reduce((s, v) => plus(s, v), null)
  );
  defineBuiltin('add/1', function* (input, [f], env) {
    let s = null;
    for (const v of evaluateNode(f, input, env)) s = plus(s, v);
    yield s;
  });
  defineValueBuiltin('any/0', (input) => iterValues(input).some(truthy));
  defineValueBuiltin('all/0', (input) => iterValues(input).every(truthy));
  defineBuiltin('any/1', function* (input, [f], env) {
    for (const v of iterValues(input)) {
      for (const r of evaluateNode(f, v, env)) {
        if (truthy(r)) {
          yield true;
          return;
        }
      }
    }
    yield false;
  });
  defineBuiltin('all/1', function* (input, [f], env) {
    for (const v of iterValues(input)) {
      for (const r of evaluateNode(f, v, env)) {
        if (!truthy(r)) {
          yield false;
          return;
        }
      }
    }
    yield true;
  });
  defineBuiltin('any/2', function* (input, [g, c], env) {
    for (const v of evaluateNode(g, input, env)) {
      for (const r of evaluateNode(c, v, env)) {
        if (truthy(r)) {
          yield true;
          return;
        }
      }
    }
    yield false;
  });
  defineBuiltin('all/2', function* (input, [g, c], env) {
    for (const v of evaluateNode(g, input, env)) {
      for (const r of evaluateNode(c, v, env)) {
        if (!truthy(r)) {
          yield false;
          return;
        }
      }
    }
    yield true;
  });
  defineBuiltin('IN/1', function* (input, [s], env) {
    for (const v of evaluateNode(s, input, env)) {
      if (compare(v, input) === 0) {
        yield true;
        return;
      }
    }
    yield false;
  });
  defineValueBuiltin('flatten/0', (input) =>
    flatten(arrOnly(input, 'flattened'), 1e9)
  );
  defineValueBuiltin('flatten/1', (input, d) =>
    d < 0
      ? fail('flatten depth must not be negative')
      : flatten(arrOnly(input, 'flattened'), d)
  );
  defineBuiltin('range/1', function* (input, [a], env) {
    for (const n of evaluateNode(a, input, env)) {
      for (let i = 0; i < n; i++) {
        tick(env);
        yield i;
      }
    }
  });
  defineBuiltin('range/2', function* (input, [a, b], env) {
    for (const f of evaluateNode(a, input, env)) {
      for (const t of evaluateNode(b, input, env)) {
        for (let i = f; i < t; i++) {
          tick(env);
          yield i;
        }
      }
    }
  });
  defineBuiltin('range/3', function* (input, [a, b, c], env) {
    for (const f of evaluateNode(a, input, env)) {
      for (const t of evaluateNode(b, input, env)) {
        for (const s of evaluateNode(c, input, env)) {
          if (s > 0) {
            for (let i = f; i < t; i += s) {
              tick(env);
              yield i;
            }
          } else if (s < 0) {
            for (let i = f; i > t; i += s) {
              tick(env);
              yield i;
            }
          }
        }
      }
    }
  });
  const mathFunctions = {
    floor: Math.floor,
    ceil: Math.ceil,
    sqrt: Math.sqrt,
    fabs: Math.abs,
    abs: Math.abs,
    exp: Math.exp,
    exp2: (v) => 2 ** v,
    exp10: (v) => 10 ** v,
    log: Math.log,
    log2: Math.log2,
    log10: Math.log10,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    trunc: Math.trunc,
    round: (v) => Math.sign(v) * Math.round(Math.abs(v))
  };
  for (const n in mathFunctions) {
    defineValueBuiltin(n + '/0', (input) =>
      mathFunctions[n](needNum(input, n))
    );
  }
  defineValueBuiltin('pow/2', (input, a, b) =>
    Math.pow(needNum(a), needNum(b))
  );
  defineValueBuiltin(
    'log/1',
    (input, b) => Math.log(needNum(input)) / Math.log(needNum(b))
  );
  defineValueBuiltin('infinite/0', () => Infinity);
  defineValueBuiltin('nan/0', () => NaN);
  defineValueBuiltin(
    'isinfinite/0',
    (input) => needNum(input) === Infinity || input === -Infinity
  );
  defineValueBuiltin('isnan/0', (input) => Number.isNaN(needNum(input)));
  defineValueBuiltin(
    'isnormal/0',
    (input) => Number.isFinite(needNum(input)) && input !== 0
  );
  defineValueBuiltin('tostring/0', tostr);
  defineValueBuiltin('tonumber/0', (input) => {
    if (typeof input === 'number') return input;
    if (typeof input === 'string') {
      const s = input.trim();
      const n = Number(s);
      if (s && !Number.isNaN(n)) return n;
    }
    fail(`Cannot parse ${short(input)} as a number`);
  });
  defineValueBuiltin('type/0', type);
  defineValueBuiltin('tojson/0', tojson);
  defineValueBuiltin('fromjson/0', (input) => {
    needStr(input);
    try {
      return JSON.parse(input);
    } catch (e) {
      fail(`${input} (while parsing '${input}')`);
    }
  });
  defineValueBuiltin('toarray/0', (input) =>
    Array.isArray(input) ? input : [input]
  );
  defineValueBuiltin('reverse/0', (input) =>
    input === null
      ? []
      : typeof input === 'string'
        ? [...input].reverse().join('')
        : Array.isArray(input)
          ? input.slice().reverse()
          : fail(`Cannot reverse ${desc(input)}`)
  );
  const sortWithKeys = (a, f, env) =>
    arrOnly(a)
      .map((v) => [[...evaluateNode(f, v, env)], v])
      .sort((p, q) => compare(p[0], q[0]));
  const groupByKey = (a, f, env) => {
    const out = [];
    let prev;
    for (const [k, v] of sortWithKeys(a, f, env)) {
      if (out.length && compare(prev, k) === 0) out[out.length - 1].push(v);
      else {
        out.push([v]);
      }
      prev = k;
    }
    return out;
  };
  defineValueBuiltin('sort/0', (input) => arrOnly(input).slice().sort(compare));
  defineBuiltin('sort_by/1', function* (input, [f], env) {
    yield sortWithKeys(input, f, env).map((p) => p[1]);
  });
  defineBuiltin('group_by/1', function* (input, [f], env) {
    yield groupByKey(input, f, env);
  });
  defineBuiltin('unique_by/1', function* (input, [f], env) {
    yield groupByKey(input, f, env).map((g) => g[0]);
  });
  defineValueBuiltin('unique/0', (input) => {
    const s = arrOnly(input).slice().sort(compare);
    return s.filter((v, i) => !i || compare(s[i - 1], v) !== 0);
  });
  defineValueBuiltin(
    'min/0',
    (input) =>
      arrOnly(input).reduce(
        (m, v) => (m === undefined || compare(v, m) < 0 ? v : m),
        undefined
      ) ?? null
  );
  defineValueBuiltin(
    'max/0',
    (input) =>
      arrOnly(input).reduce(
        (m, v) => (m === undefined || compare(v, m) >= 0 ? v : m),
        undefined
      ) ?? null
  );
  defineBuiltin('min_by/1', function* (input, [f], env) {
    const k = sortWithKeys(input, f, env);
    yield k.length ? k[0][1] : null;
  });
  defineBuiltin('max_by/1', function* (input, [f], env) {
    const k = sortWithKeys(input, f, env);
    yield k.length ? k[k.length - 1][1] : null;
  });
  const toEntries = (input) =>
    isObject(input)
      ? Object.keys(input).map((k) => ({ key: k, value: input[k] }))
      : Array.isArray(input)
        ? input.map((value, key) => ({ key, value }))
        : fail(`${desc(input)} has no keys`);
  const fromEntries = (input) => {
    const o = {};
    for (const e of iterValues(input)) {
      if (!isObject(e)) fail(`Cannot index ${type(e)} with "key"`);
      let k = null;
      for (const n of ['key', 'k', 'name', 'Name', 'K', 'Key']) {
        if (hasOwn(e, n) && e[n] !== null && e[n] !== false) {
          k = e[n];
          break;
        }
      }
      if (k === null) {
        for (const n of ['key', 'k']) {
          if (hasOwn(e, n)) {
            k = e[n];
            break;
          }
        }
      }
      const v = hasOwn(e, 'value') ? e.value : hasOwn(e, 'v') ? e.v : null;
      setKey(o, typeof k === 'string' ? k : tojson(k), v);
    }
    return o;
  };
  defineValueBuiltin('to_entries/0', toEntries);
  defineValueBuiltin('from_entries/0', fromEntries);
  defineBuiltin('with_entries/1', function* (input, [f], env) {
    const m = [];
    for (const e of toEntries(input)) {
      for (const r of evaluateNode(f, e, env)) m.push(r);
    }
    yield fromEntries(m);
  });

  defineTextBuiltins(defineBuiltin, defineValueBuiltin, evaluateNode);

  defineBuiltin('recurse/0', function* (input, args, env) {
    yield* recurse(input, env);
  });
  defineBuiltin('recurse/1', function* (input, [f], env) {
    const go = function* (v) {
      tick(env);
      yield v;
      for (const c of evaluateNode(f, v, env)) yield* go(c);
    };
    yield* go(input);
  });
  defineBuiltin('recurse/2', function* (input, [f, c], env) {
    const go = function* (v) {
      tick(env);
      yield v;
      for (const n of evaluateNode(f, v, env)) {
        const ok = firstOf(evaluateNode(c, n, env));
        if (ok && truthy(ok.v)) yield* go(n);
      }
    };
    yield* go(input);
  });
  defineBuiltin('path/1', function* (input, [f], env) {
    for (const [p] of paths(f, input, env)) yield p;
  });
  defineBuiltin('paths/0', function* (input, args, env) {
    for (const [p] of walkPaths(input, [], env)) if (p.length) yield p;
  });
  defineBuiltin('paths/1', function* (input, [f], env) {
    for (const [p, v] of walkPaths(input, [], env)) {
      if (p.length) {
        for (const r of evaluateNode(f, v, env)) if (truthy(r)) yield p;
      }
    }
  });
  defineBuiltin('leaf_paths/0', function* (input, args, env) {
    for (const [p, v] of walkPaths(input, [], env)) {
      if (p.length && (v === null || typeof v !== 'object')) yield p;
    }
  });
  defineValueBuiltin('getpath/1', (input, p) => {
    try {
      return getpath(input, p);
    } catch (e) {
      if (input === null) return null;
      throw e;
    }
  });
  defineValueBuiltin('setpath/2', (input, p, v) => setpath(input, p, 0, v));
  defineValueBuiltin('delpaths/1', (input, ps) => delpaths(input, ps));
  defineBuiltin('del/1', function* (input, [f], env) {
    yield delpaths(
      input,
      [...paths(f, input, env)].map((e) => e[0])
    );
  });
  defineBuiltin('pick/1', function* (input, [f], env) {
    let o = null;
    for (const [p] of paths(f, input, env)) {
      o = setpath(o, p, 0, getpath(input, p));
    }
    yield o;
  });
  defineBuiltin('map/1', function* (input, [f], env) {
    const o = [];
    for (const v of iterValues(input)) {
      for (const r of evaluateNode(f, v, env)) o.push(r);
    }
    yield o;
  });
  defineBuiltin('map_values/1', function* (input, [f], env) {
    yield update(input, { k: 'iter', t: { k: 'id' } }, f, env);
  });
  defineBuiltin('select/1', function* (input, [f], env) {
    for (const r of evaluateNode(f, input, env)) if (truthy(r)) yield input;
  });
  defineBuiltin('first/0', function* (input) {
    yield index(input, 0);
  });
  defineBuiltin('last/0', function* (input) {
    yield index(input, -1);
  });
  defineBuiltin('first/1', function* (input, [f], env) {
    for (const v of evaluateNode(f, input, env)) {
      yield v;
      return;
    }
  });
  defineBuiltin('last/1', function* (input, [f], env) {
    let h = null;
    for (const v of evaluateNode(f, input, env)) h = { v };
    if (h) yield h.v;
  });
  defineBuiltin('nth/1', function* (input, [n], env) {
    for (const i of evaluateNode(n, input, env)) yield index(input, i);
  });
  defineBuiltin('nth/2', function* (input, [n, f], env) {
    for (const i of evaluateNode(n, input, env)) {
      if (i < 0) fail('Out of bounds negative array index');
      let c = 0;
      for (const v of evaluateNode(f, input, env)) {
        if (c++ === i) {
          yield v;
          break;
        }
      }
    }
  });
  defineBuiltin('limit/2', function* (input, [n, f], env) {
    for (const k of evaluateNode(n, input, env)) {
      if (k <= 0) continue;
      let c = 0;
      for (const v of evaluateNode(f, input, env)) {
        yield v;
        if (++c >= k) break;
      }
    }
  });
  defineBuiltin('until/2', function* (input, [c, u], env) {
    let v = input;
    for (;;) {
      tick(env);
      const ok = firstOf(evaluateNode(c, v, env));
      if (ok && truthy(ok.v)) {
        yield v;
        return;
      }
      const n = firstOf(evaluateNode(u, v, env));
      if (!n) return;
      v = n.v;
    }
  });
  defineBuiltin('while/2', function* (input, [c, u], env) {
    const w = function* (v) {
      tick(env);
      for (const r of evaluateNode(c, v, env)) {
        if (truthy(r)) {
          yield v;
          for (const n of evaluateNode(u, v, env)) yield* w(n);
        }
      }
    };
    yield* w(input);
  });
  defineBuiltin('repeat/1', function* (input, [f], env) {
    const r = function* (v) {
      tick(env);
      yield v;
      for (const n of evaluateNode(f, v, env)) yield* r(n);
    };
    yield* r(input);
  });
  defineBuiltin('isempty/1', function* (input, [f], env) {
    for (const _ of evaluateNode(f, input, env)) {
      yield false;
      return;
    }
    yield true;
  });
  defineBuiltin('walk/1', function* (input, [f], env) {
    const w = function* (v) {
      let nv = v;
      if (Array.isArray(v)) {
        nv = [];
        for (const c of v) for (const r of w(c)) nv.push(r);
      } else if (isObject(v)) {
        nv = {};
        for (const k of Object.keys(v)) {
          const g = firstOf(w(v[k]));
          if (g) setKey(nv, k, g.v);
        }
      }
      yield* evaluateNode(f, nv, env);
    };
    yield* w(input);
  });
  defineValueBuiltin('transpose/0', (input) => {
    const a = arrOnly(input);
    const n = Math.max(0, ...a.map((r) => arrOnly(r).length));
    return Array.from({ length: n }, (_, i) =>
      a.map((r) => (i < r.length ? r[i] : null))
    );
  });
  defineBuiltin('combinations/0', function* (input) {
    const a = arrOnly(input);
    const go = function* (i, acc) {
      if (i === a.length) {
        yield acc;
        return;
      }
      for (const v of iterValues(a[i])) yield* go(i + 1, [...acc, v]);
    };
    yield* go(0, []);
  });
  const typeFilters = {
    nulls: (v) => v === null,
    booleans: (v) => typeof v === 'boolean',
    numbers: (v) => typeof v === 'number',
    strings: (v) => typeof v === 'string',
    arrays: Array.isArray,
    objects: isObject,
    iterables: (v) => v !== null && typeof v === 'object',
    scalars: (v) => v === null || typeof v !== 'object',
    values: (v) => v !== null
  };
  for (const n in typeFilters) defineTypeFilter(n, typeFilters[n]);
  defineValueBuiltin('env/0', () => ({}));
  defineValueBuiltin('now/0', () => Date.now() / 1000);
  defineValueBuiltin('todate/0', (input) =>
    new Date(needNum(input) * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z')
  );
  defineValueBuiltin('fromdate/0', (input) => {
    const t = Date.parse(needStr(input));
    return Number.isNaN(t)
      ? fail(`date "${input}" does not match format "%Y-%m-%dT%H:%M:%SZ"`)
      : Math.floor(t / 1000);
  });
  defineBuiltin('debug/0', function* (input) {
    console.log('["DEBUG:",' + tojson(input) + ']');
    yield input;
  });
  defineValueBuiltin('input_filename/0', () => null);

  return builtins;
}
