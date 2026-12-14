import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {
  INSCRIPTION_ID, MEMPOOL_TX_URL, REVEAL_TXID, RECEIPT_PATH, RECIPE_BYTES,
  verifyRecipeBytes, verifyReveal, readPinnedRecipe, readLiveReveal
} from './mainnet-recipe.mjs';

const raw = await readFile(new URL('./api/v1/mainnet-recipe.json', import.meta.url));
const payload = raw.toString('hex');

function reveal(status = {confirmed:false}) {
  return {
    txid:REVEAL_TXID,
    vin:[{witness:[
      'a5e77d6975f0aea55defc82415993750ac4644271ec0e28cc8786c27688cac316e07b48a3b078ecb5d5ac8fa5b2517aa707996d559c79727b62a83d0c8d47726',
      '207f187157b752ea0ce840273617f7df2cb33d5c825fe5cb10d75912162eb732a6ac0063036f72640101106170706c69636174696f6e2f6a736f6e004d9801' + payload + '68',
      'c07f187157b752ea0ce840273617f7df2cb33d5c825fe5cb10d75912162eb732a6'
    ]}],
    status
  };
}

test('static receipt hashes exactly before parsing and pins off-chain 7B and llama.cpp', async () => {
  assert.equal(raw.length, RECIPE_BYTES);
  const recipe = await verifyRecipeBytes(raw);
  assert.equal(recipe.weights, 'off-chain');
  assert.equal(recipe.model.repo, 'SolanaOS/lean-prover-7b-GGUF');
  assert.equal(recipe.model.size, 4_223_361_792);
  assert.equal(recipe.runtime.tag, 'b13000');
  assert.equal(INSCRIPTION_ID, REVEAL_TXID + 'i0');
});

test('same-length tamper and extra whitespace do not verify', async () => {
  const bad = new Uint8Array(raw);
  bad[22] ^= 1;
  await assert.rejects(verifyRecipeBytes(bad), /mismatch/);
  await assert.rejects(verifyRecipeBytes(Buffer.concat([raw, Buffer.from('\n')])), /size/);
});

test('only the exact reveal witness body is accepted', async () => {
  assert.deepEqual(await verifyReveal(reveal()), {state:'unconfirmed'});
  const wrongTx = reveal();
  wrongTx.txid = '00'.repeat(32);
  await assert.rejects(verifyReveal(wrongTx), /transaction/);
  const malformed = reveal();
  malformed.vin[0].witness[1] += '00';
  await assert.rejects(verifyReveal(malformed), /envelope/);
  const mutatedBody = reveal();
  mutatedBody.vin[0].witness[1] = mutatedBody.vin[0].witness[1].replace(payload, '00' + payload.slice(2));
  await assert.rejects(verifyReveal(mutatedBody), /mismatch/);
  const wrongControl = reveal();
  wrongControl.vin[0].witness[2] = '00';
  await assert.rejects(verifyReveal(wrongControl), /transaction/);
});

test('confirmed needs valid block evidence; malformed or missing status cannot claim confirmation', async () => {
  const blockHash = 'ab'.repeat(32);
  assert.deepEqual(await verifyReveal(reveal({confirmed:true,block_height:980_000,block_hash:blockHash})),
    {state:'confirmed',blockHeight:980_000,blockHash});
  await assert.rejects(verifyReveal(reveal({confirmed:true,block_height:0,block_hash:blockHash})), /confirmation/);
  await assert.rejects(verifyReveal(reveal({confirmed:true})), /confirmation/);
  await assert.rejects(verifyReveal(reveal({confirmed:'false'})), /confirmation/);
});

test('network readers use fixed paths, disallow redirects and cookies, and bound the body', async () => {
  const seen = [];
  const load = (url, opts) => {
    seen.push(url);
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.cache, 'no-store');
    return new Response(url === RECEIPT_PATH ? raw : JSON.stringify(reveal()));
  };
  assert.equal((await readPinnedRecipe(load)).weights, 'off-chain');
  assert.deepEqual(await readLiveReveal(load), {state:'unconfirmed'});
  assert.deepEqual(seen, [RECEIPT_PATH, MEMPOOL_TX_URL]);
  await assert.rejects(readPinnedRecipe(() => new Response('a'.repeat(RECIPE_BYTES + 1))), /size limit/);
  await assert.rejects(readLiveReveal(() => new Response('a'.repeat(16_385))), /size limit/);
  await assert.rejects(readLiveReveal(() => new Response('Not found', {status:404})), /unavailable/);
});

test('source links, byte digests and inscription ID in HTML match the verified recipe', async () => {
  const page = await readFile(new URL('./index.html', import.meta.url), 'utf-8');
  const recipe = await verifyRecipeBytes(raw);
  assert.ok(page.includes('https://mempool.space/tx/' + REVEAL_TXID));
  assert.ok(page.includes('https://ordinals.com/inscription/' + INSCRIPTION_ID));
  assert.ok(page.includes('https://huggingface.co/' + recipe.model.repo + '/blob/' + recipe.model.revision + '/' + recipe.model.file));
  assert.ok(page.includes('href="api/v1/mainnet-recipe.json"'));
  assert.ok(page.includes('id="boot"'));
});
