// Connect the local viewer export to an actual Token-2022 mint in memory.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {rehearse} from './mint.mjs';
import {seed,record,recipe,publish} from '../../contract/score.mjs';
const dir=new URL('../../prototype/edition/',import.meta.url);
const file=name=>new URL(name,dir);
const hash=data=>createHash('sha256').update(data).digest('hex');
const digest=name=>hash(readFileSync(file(name)));
const write=(name,data)=>writeFileSync(file(name),JSON.stringify(data,null,2)+'\n');
const study=JSON.parse(readFileSync(file('score.json')));
assert.equal(hash(JSON.stringify(study.model)),study.state.modelHash);
for(const {index,transactions,failures,sourceHash} of study.state.history)
  assert.equal(hash(JSON.stringify({index,transactions,failures})),sourceHash);
const part=name=>execFileSync('unzip',['-p',fileURLToPath(file('study.zip')),name],{maxBuffer:32*1024*1024});
const {sha256}=JSON.parse(part('manifest.json'));
for(const name of ['image.png','model.glb','timeline.json','metadata.json'])
  assert.equal(hash(part(name)),sha256[name]);
assert.deepEqual(JSON.parse(part('timeline.json')),study.recipe);
assert.equal(digest('100.png'),sha256['image.png']);
let state=seed(study.state);
for(const entry of study.state.history) state=record(state,{...entry,signer:state.recorder});
assert.deepEqual(state,study.state);
assert.deepEqual(recipe(state),study.recipe);
writeFileSync(file('model.glb'),part('model.glb'));
const name='Snowflakes / Study 01',symbol='SNOW';
write('seed.json',{name,symbol,image:'0.png',description:'The seed before the first observation.'});
const uris=['100.png','model.glb','score.json'];
write('metadata.json',{name,symbol,description:'A plate grown through four intervals of synthetic ledger activity.',
  image:uris[0],animation_url:uris[1],properties:{files:uris.map((uri,i)=>({
    uri,type:['image/png','model/gltf-binary','application/json'][i],sha256:digest(uri)
  }))}});
const base='http://127.0.0.1:8734/prototype/edition/';
const final=publish(state,{signer:state.recorder,uri:base+'metadata.json',metadataHash:digest('metadata.json')});
const receipt=rehearse({name,symbol,uri:base+'seed.json',finish:{uri:final.uri,hash:final.metadataHash}});
write('receipt.json',receipt);
console.log(receipt);
