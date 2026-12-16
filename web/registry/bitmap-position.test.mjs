import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {inspectBitmapPosition} from './bitmap-position.mjs';

const blockHash='12'.repeat(32);
const leaves=['01'.repeat(31)+'02','03'.repeat(31)+'04','05'.repeat(31)+'06'];
const genesis='4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b';
const sha = b => createHash('sha256').update(b).digest();
const pair = (a,b) => sha(sha(Buffer.concat([Buffer.from(a,'hex').reverse(),Buffer.from(b,'hex').reverse()]))).reverse().toString('hex');
const left=pair(leaves[0],leaves[1]), root=pair(left,pair(leaves[2],leaves[2]));
function fixture({index=2,count=3,block={},proof={},offline=false,body=null}={}) {
  const requests=[];
  return {requests, fetcher:async(url,options)=>{
    assert.equal(new URL(url).origin,'https://mempool.space');
    assert.equal(options.method,'GET');
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    const path=new URL(url).pathname;
    requests.push(path);
    if (offline) return new Response('',{status:503});
    if (path==='/api/block-height/404') return new Response(body ?? blockHash);
    if (path==='/api/block/'+blockHash) return Response.json({id:blockHash,height:404,
      tx_count:count,merkle_root:count===1?genesis:root,...block});
    const txid=count===1?genesis:leaves[index];
    if (path==='/api/block/'+blockHash+'/txid/'+index) return new Response(txid);
    assert.equal(path,'/api/tx/'+txid+'/merkle-proof');
    const merkle=count===1?[]:index===2?[leaves[2],left]:[leaves[1-index],pair(leaves[2],leaves[2])];
    return Response.json({block_height:404,pos:index,merkle,...proof});
  }};
}
test('district reads block evidence without any ownership lookup',async()=>{
  const f=fixture(), r=await inspectBitmapPosition('404.bitmap',f.fetcher);
  assert.equal(r.status,'block-reported'); assert.equal(r.blockHash,blockHash);
  assert.equal(r.transactionCount,3); assert.equal(f.requests.length,2);
  assert.equal(r.transactionId,null);
});
test('matches even, odd and unpaired parcel paths and byte order',async()=>{
  for (const index of [0,1,2]) {
    const f=fixture({index}), r=await inspectBitmapPosition(index+'.404.bitmap',f.fetcher);
    assert.equal(r.status,'parcel-root-matched'); assert.equal(r.transactionId,leaves[index]);
    assert.equal(r.merkleRoot,root); assert.equal(f.requests.length,4);
  }
});
test('single-transaction block has an empty proof and txid equal to root',async()=>{
  const r=await inspectBitmapPosition('0.404.bitmap',fixture({index:0,count:1}).fetcher);
  assert.equal(r.status,'parcel-root-matched'); assert.equal(r.transactionId,genesis);
});
test('rejects bad position, wrong height, altered, missing and extra siblings',async()=>{
  for (const proof of [{pos:1},{block_height:403},{merkle:[leaves[1],left]},
    {merkle:[]},{merkle:[leaves[2],left,left]},{merkle:[leaves[2],leaves[1]]}]) {
    const r=await inspectBitmapPosition('2.404.bitmap',fixture({proof}).fetcher);
    assert.equal(r.status,'parcel-unverified'); assert.equal(r.transactionId,null);
  }
});
test('out-of-range parcel stays separate from missing block and source outage',async()=>{
  const f=fixture();
  const r=await inspectBitmapPosition('3.404.bitmap',f.fetcher);
  assert.equal(r.status,'out-of-range'); assert.equal(f.requests.length,2);
  for (const bad of [{offline:true},{block:{height:403}},{block:{id:root}},
    {block:{tx_count:-1}},{body:'a'.repeat(4096)}]) {
    assert.equal((await inspectBitmapPosition('2.404.bitmap',fixture(bad).fetcher)).status,'unavailable');
  }
});
test('invalid coordinate makes no external requests',async()=>{
  const f=fixture();
  await assert.rejects(inspectBitmapPosition('02.404.bitmap',f.fetcher));
  assert.equal(f.requests.length,0);
});
