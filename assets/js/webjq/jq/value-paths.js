import { tick } from './evaluation-context.js';
import {
  compare,
  fail,
  hasOwn,
  isObject,
  setKey,
  short,
  type
} from './values.js';

function sliceBounds(len, s, e) {
  if (
    (s !== null && typeof s !== 'number') ||
    (e !== null && typeof e !== 'number')
  ) {
    fail('Start and end indices of an array slice must be numbers');
  }
  let a = s === null ? 0 : Math.floor(s),
    b = e === null ? len : Math.ceil(e);
  if (a < 0) a = Math.max(0, len + a);
  if (b < 0) b = Math.max(0, len + b);
  a = Math.min(a, len);
  b = Math.min(b, len);
  if (b < a) b = a;
  return [a, b];
}
export function slice(t, s, e) {
  if (t === null) return null;
  if (typeof t === 'string') {
    const cs = [...t];
    const [a, b] = sliceBounds(cs.length, s, e);
    return cs.slice(a, b).join('');
  }
  if (Array.isArray(t)) {
    const [a, b] = sliceBounds(t.length, s, e);
    return t.slice(a, b);
  }
  fail(`Cannot index ${type(t)} with object`);
}
export function indices(x, i) {
  if (x === null) return null;
  if (typeof x === 'string' && typeof i === 'string') {
    if (!i) return null;
    const r = [];
    let p = x.indexOf(i);
    while (p >= 0) {
      r.push(p);
      p = x.indexOf(i, p + 1);
    }
    return r;
  }
  if (Array.isArray(x) && Array.isArray(i)) {
    if (!i.length) return null;
    const r = [];
    for (let p = 0; p + i.length <= x.length; p++) {
      if (i.every((v, j) => compare(v, x[p + j]) === 0)) r.push(p);
    }
    return r;
  }
  if (Array.isArray(x)) {
    const r = [];
    x.forEach((v, p) => {
      if (compare(v, i) === 0) r.push(p);
    });
    return r;
  }
  fail(`Cannot determine indices of ${short(i)} in ${type(x)}`);
}
export function index(t, k) {
  if (
    isObject(k) &&
    (t === null || typeof t === 'string' || Array.isArray(t))
  ) {
    return slice(t, k.start ?? null, k.end ?? null);
  }
  if (
    t === null &&
    (typeof k === 'string' || typeof k === 'number' || k === null)
  ) {
    return null;
  }
  if (isObject(t) && typeof k === 'string') return hasOwn(t, k) ? t[k] : null;
  if (Array.isArray(t) && typeof k === 'number') {
    let i = Math.floor(k);
    if (i < 0) i += t.length;
    return i >= 0 && i < t.length ? t[i] : null;
  }
  if (Array.isArray(t) && Array.isArray(k)) return indices(t, k);
  fail(
    `Cannot index ${type(t)} with ${typeof k === 'string' ? '"' + k + '"' : type(k)}`
  );
}
export function getpath(x, p) {
  if (!Array.isArray(p)) fail('Path must be specified as an array');
  let v = x;
  for (const k of p) {
    if (v === null) return null;
    v = index(v, k);
  }
  return v;
}
export function setpath(x, p, i, v) {
  if (!Array.isArray(p)) fail('Path must be specified as an array');
  if (i === p.length) return v;
  const k = p[i];
  if (typeof k === 'string') {
    if (x !== null && !isObject(x)) fail(`Cannot index ${type(x)} with "${k}"`);
    const o = x === null ? {} : { ...x };
    return setKey(o, k, setpath(hasOwn(o, k) ? o[k] : null, p, i + 1, v));
  }
  if (typeof k === 'number') {
    if (x !== null && !Array.isArray(x)) {
      fail(`Cannot index ${type(x)} with number`);
    }
    const a = x === null ? [] : x.slice();
    let j = Math.floor(k);
    if (j < 0) {
      j += a.length;
      if (j < 0) fail('Out of bounds negative array index');
    }
    while (a.length < j) a.push(null);
    a[j] = setpath(j < a.length ? a[j] : null, p, i + 1, v);
    return a;
  }
  if (isObject(k)) {
    const a = x === null ? [] : x;
    if (!Array.isArray(a)) {
      fail(`Cannot update field at object index of ${type(x)}`);
    }
    const [s, e] = sliceBounds(a.length, k.start ?? null, k.end ?? null);
    const nv = setpath(a.slice(s, e), p, i + 1, v);
    if (!Array.isArray(nv)) {
      fail('A slice of an array can only be assigned another array');
    }
    return [...a.slice(0, s), ...nv, ...a.slice(e)];
  }
  fail(`Invalid path component ${short(k)}`);
}
function delpath(x, p) {
  if (!p.length) return null;
  if (x === null) return null;
  const k = p[0];
  if (p.length === 1) {
    if (typeof k === 'string') {
      if (!isObject(x)) {
        fail(`Cannot delete field at object index of ${type(x)}`);
      }
      const o = { ...x };
      delete o[k];
      return o;
    }
    if (typeof k === 'number') {
      if (!Array.isArray(x)) fail(`Cannot delete field at index of ${type(x)}`);
      let j = Math.floor(k);
      if (j < 0) j += x.length;
      if (j < 0 || j >= x.length) return x;
      const a = x.slice();
      a.splice(j, 1);
      return a;
    }
    if (isObject(k)) {
      if (!Array.isArray(x)) fail(`Cannot delete slice of ${type(x)}`);
      const [s, e] = sliceBounds(x.length, k.start ?? null, k.end ?? null);
      return [...x.slice(0, s), ...x.slice(e)];
    }
    fail(`Invalid path component ${short(k)}`);
  }
  const child = index(x, k);
  if (child === null) return x;
  return setpath(x, [k], 0, delpath(child, p.slice(1)));
}
export function delpaths(x, paths) {
  if (!Array.isArray(paths)) fail('Paths must be specified as an array');
  let previous;
  for (const path of paths.slice().sort((a, b) => compare(b, a))) {
    if (previous && compare(path, previous) === 0) continue;
    x = delpath(x, path);
    previous = path;
  }
  return x;
}
export function* recurse(x, env) {
  tick(env);
  yield x;
  if (Array.isArray(x)) for (const c of x) yield* recurse(c, env);
  else if (isObject(x)) {
    for (const k of Object.keys(x)) yield* recurse(x[k], env);
  }
}
export function* walkPaths(x, p, env) {
  tick(env);
  yield [p, x];
  if (Array.isArray(x)) {
    for (let i = 0; i < x.length; i++) yield* walkPaths(x[i], [...p, i], env);
  } else if (isObject(x)) {
    for (const k of Object.keys(x)) yield* walkPaths(x[k], [...p, k], env);
  }
}
