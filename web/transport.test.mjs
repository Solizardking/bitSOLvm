import './mainnet-recipe.test.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {rehearse} from './transport.mjs';
test('browser synthetic fixture verifies all four chunks and pinned whole digest',async()=>{const calls=[];const r=await rehearse((i)=>calls.push(i));assert.deepEqual(calls,[1,2,3,4]);assert.equal(r.bytes,1185376);assert.equal(r.sha256,'65ba98d7b0471a0ffb4e61d8ff50f8433b59530fcfd868c6acec3c32374b5dae');assert.equal(r.byteIntegrity,true);assert.equal(r.bitcoin,false);assert.equal(r.inference,false);assert.equal(r.proof,false);});
