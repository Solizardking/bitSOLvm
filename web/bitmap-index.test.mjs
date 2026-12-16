import test from 'node:test';
import assert from 'node:assert/strict';
import {lookupBitmapDistrict} from './registry/bitmap-index.mjs';

const id = 'a'.repeat(64)+'i0';
const output = 'b'.repeat(64)+':1';
const address = 'bc1phj8hgzeptthkur9se2jq5vex7vlyhc8ul689svxea0xsn6r43z7sekz6qh';
function mock({body='840000.bitmap',metadata={},reply={},fail=false}={}) {
  let gets=0, call;
  return async (url,opts) => {
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');
    if (url.startsWith('https://ordinals.com/r/')) {
      assert.ok(url.endsWith('/'+id));
      return Response.json({id,delegate:null,height:840001,content_type:'text/plain;charset=utf-8',
        output,satpoint:output+':0',address,...metadata});
    }
    if (url.startsWith('https://ordinals.com/content/')) return new Response(body);
    assert.equal(new URL(url).origin,'https://bitmap.trac.network');
    if (fail) return new Response('',{status:502});
    if (opts.method==='POST') {
      if (opts.body.startsWith('42')) [,call]=JSON.parse(opts.body.slice(2));
      return new Response('ok');
    }
    gets++;
    if (gets===1) return new Response('0{"sid":"fixture_session"}');
    if (gets===2) return new Response('40{"sid":"fixture_socket"}');
    assert.deepEqual(call.args,[840000]);
    return new Response('42'+JSON.stringify(['response',{...call,error:'',result:{inscription_id:id},...reply}]));
  };
}
test('index-selected district body and observed holder are distinct evidence',async()=>{
  const r=await lookupBitmapDistrict('840000.bitmap',mock());
  assert.equal(r.claimStatus,'index-reported-content-matched');
  assert.equal(r.ownerStatus,'explorer-reported');
  assert.equal(r.ownerAddress,address);
  assert.equal(r.output,output);
  assert.equal(r.independentlyVerified,false);
  assert.ok(Date.parse(r.observedAt));
});
test('rejects wrong bytes, another inscription, delegation and predating claim',async()=>{
  for(const overrides of [{body:'840000.bitmap\n'},{metadata:{id:'wrong'}},{metadata:{delegate:id}},{metadata:{height:839999}}]){
    const r=await lookupBitmapDistrict('840000.bitmap',mock(overrides));
    assert.equal(r.claimStatus,'mismatch');
    assert.equal(r.ownerAddress,null);
  }
});
test('unavailable index, absent claim and wrong echo stay unknown',async()=>{
  for (const overrides of [{fail:true},{reply:{result:null}},{reply:{args:[404]}},{reply:{result:{inscription_id:'invalid'}}}]){
    const r=await lookupBitmapDistrict('840000.bitmap',mock(overrides));
    assert.equal(r.claimStatus,'unavailable');
    assert.equal(r.ownerAddress,null);
  }
});
test('missing owner is not inferred; parcels make no requests',async()=>{
  const r=await lookupBitmapDistrict('840000.bitmap',mock({metadata:{satpoint:'different'}}));
  assert.equal(r.claimStatus,'index-reported-content-matched');
  assert.equal(r.ownerAddress,null);
  let requests=0;
  assert.equal((await lookupBitmapDistrict('0.840000.bitmap',()=>{requests++})).claimStatus,'unsupported');
  assert.equal(requests,0);
});
