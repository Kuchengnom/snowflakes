import test from 'node:test';
import assert from 'node:assert/strict';
import {grow, mesh} from '../prototype/src/sim/reiter.mjs';

const settings = {radius: 110, steps: 1100, beta: 0.5, gamma: 0.0001, alpha: 1};

test('fern grows deterministically with six-fold symmetry and no boundary contact', () => {
  const early = grow({...settings, steps: 500});
  const result = grow(settings);
  assert(result.cells.length > early.cells.length);
  assert.equal(result.contact, false);
  assert.equal(result.steps, settings.steps);
  assert.deepEqual(grow(settings).cells, result.cells);
  const keys = new Set(result.cells.map(({q,r}) => q+','+r));
  for (const {q,r} of result.cells) {
    assert(keys.has((-r)+','+(q+r)), 'rotation must preserve frozen cells');
    assert(keys.has(r+','+q), 'reflection must preserve frozen cells');
  }
  assert.equal(result.cells.length, 5695);
});

test('larger domain preserves the result, smaller domain reports contact', () => {
  const result = grow(settings);
  const larger = grow({...settings, radius: 120});
  assert.equal(larger.contact, false);
  assert.deepEqual(larger.cells, result.cells);
  assert.equal(grow({...settings, radius: 90}).contact, true);
});

test('extruded exterior is a closed consistently oriented mesh', () => {
  const result = mesh([{q:0,r:0}, {q:1,r:0}], 0.35);
  const vertices = [];
  for (let i=0; i<result.positions.length; i+=3) {
    vertices.push(result.positions.slice(i,i+3).map(v => Math.round(v*1e8)).join(','));
  }
  const edges = new Map();
  for (let i=0; i<result.indices.length; i+=3) {
    const tri = result.indices.slice(i,i+3).map(n => vertices[n]);
    assert.equal(new Set(tri).size, 3);
    for (let j=0;j<3;j++) {
      const a=tri[j], b=tri[(j+1)%3];
      const key=[a,b].sort().join('|');
      const entry=edges.get(key) ?? [0,0];
      entry[0]++;
      entry[1] += a<b ? 1 : -1;
      edges.set(key,entry);
    }
  }
  for (const [count,orientation] of edges.values()) {
    assert.equal(count,2);
    assert.equal(orientation,0);
  }
  assert(result.positions.some((value,i) => i%3===2 && value>0));
  assert(result.positions.some((value,i) => i%3===2 && value<0));
});
