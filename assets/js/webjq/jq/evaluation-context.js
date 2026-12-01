const evaluationBudget = Symbol('evaluation budget');
const MAX_STEPS = 3e7;
export function tick(env) {
  if (++env[evaluationBudget].steps > MAX_STEPS) {
    throw new Error('stopped: too much work (infinite loop?)');
  }
}

export function createEnvironment() {
  return Object.assign(Object.create(null), {
    ENV: {},
    [evaluationBudget]: { steps: 0 }
  });
}

export function firstOf(results) {
  for (const v of results) return { v };
  return null;
}
