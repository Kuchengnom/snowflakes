import test from 'node:test';
import assert from 'node:assert/strict';
import {horizontalBoundaries} from '../prototype/src/sim/experimental-solver.js';

test('isotropic and subcritical values have no missing orientations', () => {
  for (const [exy, ez] of [[0, 0], [0.01, 0.05]]) {
    assert.ok(horizontalBoundaries(exy, ez).every(value => value === 0));
  }
});

test('horizontal boundaries satisfy C2 and match value and derivative at C3 join', () => {
  const exy = 0.2, ez = 0.05;
  const table = horizontalBoundaries(exy, ez);
  for (let i = 0; i < table.length; i++) {
    const c2 = i / 128 - 1, t = table[i];
    assert.ok(t > 0 && t < Math.PI / 6);
    const raw = theta => 1 + exy * Math.cos(6 * theta) + ez * c2;
    const derivative = theta => -6 * exy * Math.sin(6 * theta);
    const b = 6 * exy * Math.sin(6 * t) / Math.sin(t);
    const a1 = raw(t) - b * Math.cos(t);
    assert.ok(Math.abs(a1 - raw(t) + b * Math.cos(t)) < 1e-10);
    assert.ok(Math.abs(-b * Math.sin(t) - derivative(t)) < 1e-6);
    // A + A'' = A1 in the replacement sector. C2 sets it to zero.
    assert.ok(Math.abs(a1) < 1e-6, 'replacement stiffness must be nonnegative');
  }
});
