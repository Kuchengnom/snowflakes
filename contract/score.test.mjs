import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,record,publish,recipe} from './score.mjs';
const hash = 'a'.repeat(64);
const start = seed({mint:'01',recorder:'studio',slot:20,span:10,modelHash:hash});
const sample = {signer:'studio',now:30,index:0,transactions:900,failures:90,sourceHash:hash};
const media = {signer:'studio',uri:'ipfs://fixture/metadata.json',metadataHash:hash};
test('reject premature, unauthorized, malformed and repeated observations',()=>{
  for (const change of [{now:29},{index:1},{signer:'other'},{failures:901},{transactions:-1},{sourceHash:''}])
    assert.throws(()=>record(start,{...sample,...change}));
  assert.throws(()=>record(record(start,sample),sample));
  assert.throws(()=>publish(start,media));
  assert.throws(()=>recipe(start));
});
test('late submissions preserve four windows and seal the score',()=>{
  let state = start;
  for(let index=0; index<4; index++) state=record(state,{...sample,index,now:90});
  assert.equal(state.history[3].end,60);
  assert.deepEqual(recipe(state).tracks.gamma.map(x=>x.value),Array(5).fill(.26));
  assert.equal(recipe(state).tracks.u[0].value,.44);
  assert.throws(()=>record(state,{...sample,index:4,now:100}));
  assert.throws(()=>publish(state,{...media,signer:'other'}));
  assert.throws(()=>publish(state,{...media,metadataHash:''}));
  const final=publish(state,media);
  assert.throws(()=>publish(final,media));
  assert.equal(start.history.length,0);
});
test('quiet windows and high activity are bounded',()=>{
  for(const [transactions,humidity] of [[0,350],[4294967295,450]])
    assert.equal(record(start,{...sample,transactions,failures:0}).history[0].humidity,humidity);
});
