export class JqError extends Error {
  constructor(value) {
    super(typeof value === 'string' ? value : JSON.stringify(value));
    this.value = value;
  }
}
export const fail = (message) => {
  throw new JqError(message);
};

export const isObject = (v) =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
export const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const truthy = (v) => v !== null && v !== false;
export const type = (value) => {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
};
export const tojson = (v) => JSON.stringify(v);
export const tostr = (v) => (typeof v === 'string' ? v : tojson(v));
export const short = (v) => {
  const s = tojson(v) ?? 'null';
  return s.length > 11 ? s.slice(0, 10) + '...' : s;
};
export const desc = (v) => `${type(v)} (${short(v)})`;
export const setKey = (o, k, v) => {
  if (k === '__proto__') {
    Object.defineProperty(o, k, {
      value: v,
      enumerable: true,
      writable: true,
      configurable: true
    });
  } else {
    o[k] = v;
  }
  return o;
};
export const needStr = (x, m) =>
  typeof x === 'string' ? x : fail(m || `${desc(x)} is not a string`);
export const needNum = (x, n) =>
  typeof x === 'number'
    ? x
    : fail(`${desc(x)} number required${n ? ' for ' + n : ''}`);
export const arrOnly = (x, w) =>
  Array.isArray(x)
    ? x
    : fail(`${desc(x)} cannot be ${w || 'sorted, as it is not an array'}`);
export const iterValues = (x) =>
  Array.isArray(x)
    ? x
    : isObject(x)
      ? Object.values(x)
      : fail(`Cannot iterate over ${x === null ? 'null' : desc(x)}`);

// jq defines a total order across types; objects are compared by keys first.
function typeOrder(value) {
  if (value === null) return 0;
  if (value === false) return 1;
  if (value === true) return 2;
  if (typeof value === 'number') return 3;
  if (typeof value === 'string') return 4;
  if (Array.isArray(value)) return 5;
  return 6;
}

export function compare(left, right) {
  const leftOrder = typeOrder(left);
  const rightOrder = typeOrder(right);
  if (leftOrder !== rightOrder) return leftOrder - rightOrder;
  if (leftOrder === 3 || leftOrder === 4) {
    if (left < right) return -1;
    if (left > right) return 1;
    return 0;
  }
  if (leftOrder === 5) {
    for (let i = 0; i < Math.min(left.length, right.length); i++) {
      const order = compare(left[i], right[i]);
      if (order) return order;
    }
    return left.length - right.length;
  }
  if (leftOrder === 6) {
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    const keyOrder = compare(leftKeys, rightKeys);
    if (keyOrder) return keyOrder;
    for (const key of leftKeys) {
      const order = compare(left[key], right[key]);
      if (order) return order;
    }
  }
  return 0;
}
const deepMerge = (a, b) => {
  const o = { ...a };
  for (const k of Object.keys(b)) {
    setKey(
      o,
      k,
      isObject(o[k]) && isObject(b[k]) ? deepMerge(o[k], b[k]) : b[k]
    );
  }
  return o;
};
export function plus(a, b) {
  if (a === null) return b;
  if (b === null) return a;
  const ta = type(a);
  if (ta === type(b)) {
    if (ta === 'number' || ta === 'string') return a + b;
    if (ta === 'array') return a.concat(b);
    if (ta === 'object') return { ...a, ...b };
  }
  fail(`${desc(a)} and ${desc(b)} cannot be added`);
}
export function applyBinaryOperator(op, a, b) {
  switch (op) {
    case '+':
      return plus(a, b);
    case '-':
      if (typeof a === 'number' && typeof b === 'number') return a - b;
      if (Array.isArray(a) && Array.isArray(b)) {
        return a.filter((x) => !b.some((y) => compare(x, y) === 0));
      }
      fail(`${desc(a)} and ${desc(b)} cannot be subtracted`);
    case '*':
      if (typeof a === 'number' && typeof b === 'number') return a * b;
      if (
        (typeof a === 'string' && typeof b === 'number') ||
        (typeof b === 'string' && typeof a === 'number')
      ) {
        const [s, n] = typeof a === 'string' ? [a, b] : [b, a];
        return n <= 0 ? null : s.repeat(Math.max(1, Math.ceil(n)));
      }
      if (isObject(a) && isObject(b)) return deepMerge(a, b);
      fail(`${desc(a)} and ${desc(b)} cannot be multiplied`);
    case '/':
      if (typeof a === 'number' && typeof b === 'number') {
        if (b === 0) {
          fail(
            `${desc(a)} and ${desc(b)} cannot be divided because the divisor is zero`
          );
        }
        return a / b;
      }
      if (typeof a === 'string' && typeof b === 'string') {
        return a === '' ? [] : a.split(b);
      }
      fail(`${desc(a)} and ${desc(b)} cannot be divided`);
    case '%':
      if (typeof a === 'number' && typeof b === 'number') {
        const x = Math.trunc(a),
          y = Math.trunc(b);
        if (y === 0) {
          fail(
            `${desc(a)} and ${desc(b)} cannot be divided because the divisor is zero`
          );
        }
        return x % y;
      }
      fail(`${desc(a)} and ${desc(b)} cannot be divided`);
    case '==':
      return compare(a, b) === 0;
    case '!=':
      return compare(a, b) !== 0;
    case '<':
      return compare(a, b) < 0;
    case '<=':
      return compare(a, b) <= 0;
    case '>':
      return compare(a, b) > 0;
    case '>=':
      return compare(a, b) >= 0;
  }
}

export function contains(a, b, inner) {
  if (type(a) !== type(b)) {
    if (inner) return false;
    fail(`${desc(a)} and ${desc(b)} cannot have their containment checked`);
  }
  if (isObject(b)) {
    return Object.keys(b).every(
      (k) => hasOwn(a, k) && contains(a[k], b[k], true)
    );
  }
  if (Array.isArray(b)) {
    return b.every((bv) => a.some((av) => contains(av, bv, true)));
  }
  if (typeof b === 'string') return a.includes(b);
  return compare(a, b) === 0;
}
export const flatten = (a, d) => {
  const o = [];
  for (const v of a) {
    if (Array.isArray(v) && d > 0) o.push(...flatten(v, d - 1));
    else {
      o.push(v);
    }
  }
  return o;
};
