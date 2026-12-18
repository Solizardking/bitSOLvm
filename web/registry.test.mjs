import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {verifyHauhauReveal,readHauhauReveal,REVEAL_TXID,COMMIT_TXID,MODEL_ID,EXACT_BODY,MEMPOOL_TX_URL} from './registry/hauhau.mjs';
const script='207d2e73c30cac34aeabd8558e0d28c6592beba55efc783fd8840dc15f3fcf4f3eac0063036f7264010118746578742f706c61696e3b636861727365743d7574662d38004c927b0a20202270223a2022626974736f6c766d222c0a20202276223a20312c0a2020226f70223a20227265676973746572222c0a2020226b696e64223a20226d6f64656c222c0a2020226964223a202236633662386661366162336633393363376463633334663734643239633233393866633961333835323937303534363136653464663066626666326565303366220a7d68';
const fixture=()=>({txid:REVEAL_TXID,vin:[{txid:COMMIT_TXID,vout:0,witness:['9bfc5cb569e45098d928ff68e45eda953639f54b1602f90d3762a0b9def709e0741df82c808013cab7ac503f6e07b1e2895d843a9bd7ed95b840b89d14ec1cc5',script,'c07d2e73c30cac34aeabd8558e0d28c6592beba55efc783fd8840dc15f3fcf4f3e']}],status:{confirmed:false}});
test('observed witness matches exact ID and is not a tagged registration',async()=>{
  const r=await verifyHauhauReveal(fixture());
  assert.equal(r.state,'unconfirmed');assert.equal(r.payloadBytes,146);assert.equal(r.modelId,MODEL_ID);
  assert.equal(r.metaprotocolTag,null);assert.equal(r.taggedRegistration,false);assert.equal(r.independentlyVerified,false);
});
test('provider confirmation cannot upgrade tag or verification',async()=>{
  const f=fixture();f.status={confirmed:true,block_height:980216,block_hash:'2'.repeat(64)};
  assert.equal((await verifyHauhauReveal(f)).state,'confirmed');
  assert.equal((await verifyHauhauReveal(f)).taggedRegistration,false);
  delete f.status.block_hash;await assert.rejects(verifyHauhauReveal(f),/Invalid explorer confirmation/);
});
test('rejects wrong tx and commit, changed body, injected tag and extra witness data',async()=>{
  for(const edit of [f=>{f.txid=COMMIT_TXID},f=>{f.vin[0].vout=1},f=>{f.vin[0].witness[1]=script.replace('6565303366','6565303367')},
    f=>{f.vin[0].witness[1]=script.replace('004c92','010708626974736f6c766d004c92')},f=>f.vin[0].witness.push('01')]){
    const f=fixture();edit(f);await assert.rejects(verifyHauhauReveal(f),/did not match/);
  }
});
test('bounded source uses exact endpoint and rejects oversized data',async()=>{
  const f=await readHauhauReveal(async(url,opt)=>{assert.equal(url,MEMPOOL_TX_URL);assert.equal(opt.redirect,'error');return new Response(JSON.stringify(fixture()));});
  assert.equal(f.state,'unconfirmed');
  await assert.rejects(readHauhauReveal(async()=>new Response('x'.repeat(16385))),/exceeds limit/);
});
test('registry page states the proposed Solana contract is not deployed',async()=>{
  const page=await readFile(new URL('./registry/index.html',import.meta.url),'utf8');
  assert.ok(page.includes('is not deployed'));
  assert.ok(page.includes('REGISTRY-GENESIS.md'));
});
test('both catalog payload digests reproduce and no Solana record is claimed',async()=>{
  const root=new URL('./api/v1/',import.meta.url);
  const {models}=JSON.parse(await readFile(new URL('model-registry.json',root),'utf8'));
  assert.equal(models.length,2);
  for(const m of models){
    const b=await readFile(new URL(m.bitcoin.payloadPath,root));
    assert.equal(createHash('sha256').update(b).digest('hex'),m.bitcoin.payloadSha256);
    assert.equal(m.solana,null);if(m.modelId)assert.equal(b.toString(),EXACT_BODY);
  }
});
