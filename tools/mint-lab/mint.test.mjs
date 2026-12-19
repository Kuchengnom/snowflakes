import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rehearse } from './mint.mjs';

test('local Token-2022 mint has one token and matching metadata', () => {
  const result = rehearse({name:'Snowflake 001', symbol:'SNOW', uri:'https://example.invalid/001.json'});
  assert.equal(result.standard, 'Token-2022');
  assert.equal(result.supply, '1');
  assert.equal(result.decimals, 0);
  assert.equal(result.mintAuthority, null);
  assert.deepEqual(result.metadata, {name:'Snowflake 001', symbol:'SNOW', uri:'https://example.invalid/001.json'});
  assert.equal(result.transactions, 2);
});

test('rejects invalid metadata before creating accounts', () => {
  for (const data of [{name:''}, {symbol:'TOO-LONG-SYMBOL'}, {uri:'x'.repeat(201)}]) {
    assert.throws(() => rehearse(data), /Invalid/);
  }
});

test('replace seed metadata, commit final digest and lock metadata',()=>{
  const finish={uri:'https://example.invalid/finished.json',hash:'a'.repeat(64)};
  const result=rehearse({finish});
  assert.equal(result.metadata.uri,finish.uri);
  assert.equal(result.metadataLocked,true);
  assert.equal(result.transactions,3);
  assert.throws(()=>rehearse({finish:{...finish,hash:'invalid'}}));
});
