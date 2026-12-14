import test from 'node:test';
import assert from 'node:assert/strict';
import {demo} from './demo.mjs';
test('standalone four-chunk demo reports only synthetic transport evidence',{timeout:30000},async()=>{
  const r=await demo();
  assert.equal(r.bytes,1185376);
  assert.equal(r.chunks,4);
  assert.equal(r.byteEqual,true);
  assert.equal(r.inference,false);
  assert.equal(r.bitcoin,false);
  assert.equal(r.proof,false);
});
