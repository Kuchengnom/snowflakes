import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {seed,record,recipe} from './score.mjs';
const hash = data => createHash('sha256').update(data).digest('hex');
const sources = ['contract/score.mjs','prototype/src/sim/solver.js','prototype/src/sim/timeline.js'];
// Only the shared solver imports anisotropy.js.
if (readFileSync('prototype/src/sim/solver.js','utf8').includes('./anisotropy.js')) sources.push('prototype/src/sim/anisotropy.js');
const model = Object.fromEntries(sources.map(path => [path,hash(readFileSync(path))]));
let state = seed({mint:'fixture-01',recorder:'studio',slot:1000,span:100,modelHash:hash(JSON.stringify(model))});
for (const [transactions,failures] of [[2000,0],[9000,900],[3500,175],[6000,0]]) {
  const index = state.history.length;
  state = record(state,{signer:'studio',now:1105 + 100*index,index,transactions,failures,
    sourceHash:hash(JSON.stringify({index,transactions,failures}))});
}
console.log(JSON.stringify({simulation:'synthetic observations',model,state,recipe:recipe(state)},null,2));
