import test from 'node:test';
import assert from 'node:assert/strict';
import {measure} from './metrics.js';
test('projection and six face counts track ice and nonfinite values',()=>{
  const phi=new Float32Array(27).fill(-1);
  phi[0]=1; phi[13]=1; phi[26]=1; phi[8]=NaN;
  const {projection,metrics}=measure(phi,{nx:3,ny:3,nz:3});
  assert.equal(metrics.finite,false);
  assert.equal(metrics.ice,3);
  assert.deepEqual(metrics.contacts,{xMin:1,xMax:1,yMin:1,yMax:1,zMin:1,zMax:1});
  assert.equal(projection.reduce((a,b)=>a+b,0),3);
});
