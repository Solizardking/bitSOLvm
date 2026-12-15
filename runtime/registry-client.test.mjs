import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync, sign} from 'node:crypto';
import {genesisAccountVector} from './registry-genesis-layout.mjs';
import * as c from './registry-client.mjs';

const vec = JSON.parse(readFileSync(new URL('./fixtures/registry-client-vectors.json', import.meta.url)));

test('base58 round-trips and rejects junk', () => {
  for (const x of vec.cases) assert.equal(c.b58encode(c.address(x.program)), x.program);
  assert.equal(c.b58encode(Buffer.alloc(32)), c.SYSTEM_PROGRAM);
  assert.throws(() => c.b58decode('0OIl'), /Invalid/);
  assert.throws(() => c.address('abc'), /32 bytes/);
});
test('PDA + bump match @solana/web3.js reference vectors', () => {
  for (const x of vec.cases) {
    const d = c.deriveModelPda(x.program);
    assert.equal(d.pda, x.pda); assert.equal(d.bump, x.bump);
  }
});
test('seed is the 32 decoded bytes; the hex string cannot be used as a seed', () => {
  assert.equal(c.recipeSeed().length, 32);
  assert.throws(() => c.findProgramAddress([c.MODEL_SEED, Buffer.from(c.RECIPE_SHA256)], c.address(vec.cases[0].program)), /Seed too long/);
  assert.throws(() => c.recipeSeed('30D2'), /64 lowercase hex/);
});
test('derived PDA is off curve; on-curve points are recognized', () => {
  for (const x of vec.cases) assert.equal(c.isOnCurve(c.address(x.pda)), false);
  for (const x of vec.cases) assert.equal(c.isOnCurve(c.address(x.payer)), true); // real pubkeys
});
test('system program and non-32-byte IDs are refused', () => {
  assert.throws(() => c.deriveModelPda(c.SYSTEM_PROGRAM), /System Program/);
  assert.throws(() => c.deriveModelPda('3qbR1eZR'), /32 bytes/);
});
test('built message is byte-identical to web3.js serializeMessage', () => {
  for (const x of vec.cases) {
    const m = c.buildRegisterMessage({programId: x.program, payer: x.payer, blockhash: x.blockhash});
    assert.equal(m.toString('base64'), x.message);
    const info = c.inspectMessage(m, {programId: x.program, payer: x.payer});
    assert.equal(info.pda, x.pda);
  }
});
test('inspectMessage rejects every single-byte tamper of structure and keys', () => {
  const x = vec.cases[0];
  const m = c.buildRegisterMessage({programId: x.program, payer: x.payer, blockhash: x.blockhash});
  for (let i = 0; i < m.length; i++) {
    if (i >= 132 && i < 164) continue; // blockhash bytes are free by design
    const t = Buffer.from(m); t[i] ^= 1;
    assert.throws(() => c.inspectMessage(t, {programId: x.program, payer: x.payer}), /rejected/, `byte ${i}`);
  }
  assert.throws(() => c.inspectMessage(Buffer.concat([m, Buffer.from([0])])), /rejected/);
  assert.throws(() => c.inspectMessage(m, {programId: vec.cases[1].program}), /program ID mismatch/);
  assert.throws(() => c.inspectMessage(m, {payer: vec.cases[1].program}), /payer mismatch/);
});
test('payer may not be the PDA, program or System Program', () => {
  const x = vec.cases[0];
  for (const bad of [x.program, x.pda, c.SYSTEM_PROGRAM])
    assert.throws(() => c.buildRegisterMessage({programId: x.program, payer: bad, blockhash: x.blockhash}), /distinct/);
});
test('attachSignature accepts the payer signature only', () => {
  const {publicKey, privateKey} = generateKeyPairSync('ed25519');
  const payer = c.b58encode(publicKey.export({format: 'der', type: 'spki'}).subarray(-32));
  const x = vec.cases[0];
  const m = c.buildRegisterMessage({programId: x.program, payer, blockhash: x.blockhash});
  const sig = sign(null, m, privateKey);
  const tx = c.attachSignature(m, sig);
  assert.equal(tx.length, 1 + 64 + m.length); assert.equal(tx[0], 1);
  assert.throws(() => c.attachSignature(m, Buffer.alloc(64)), /does not verify/);
  assert.throws(() => c.attachSignature(m, sig.subarray(1)), /64 bytes/);
  assert.equal(c.unsignedTransaction(m).subarray(1, 65).equals(Buffer.alloc(64)), true);
});

// ---- decoder: valid and invalid receipts ----------------------------------
const prog = vec.cases[0].program;
const {bump} = c.deriveModelPda(prog);
const good = () => ({owner: prog, executable: false, lamports: 1_500_000, data: genesisAccountVector(bump)});
test('valid receipt passes and reports a stable digest', () => {
  const r = c.validateRegistryAccount(good(), {programId: prog, minRentLamports: 1_000_000});
  assert.equal(r.ok, true); assert.equal(r.accountSha256.length, 64);
  assert.equal(r.accountSha256, c.validateRegistryAccount(good(), {programId: prog}).accountSha256);
});
test('invalid receipts fail closed', () => {
  const bad = (f) => c.validateRegistryAccount(f(good()), {programId: prog, minRentLamports: 1_000_000});
  assert.match(bad(() => null).errors[0], /does not exist/);
  assert.equal(bad((a) => ({...a, owner: c.SYSTEM_PROGRAM})).ok, false);
  assert.equal(bad((a) => ({...a, executable: true})).ok, false);
  assert.equal(bad((a) => ({...a, lamports: 1})).ok, false);
  assert.equal(bad((a) => ({...a, data: Buffer.concat([a.data, Buffer.alloc(1)])})).ok, false);
  assert.equal(bad((a) => ({...a, data: a.data.subarray(0, 127)})).ok, false);
  for (let i = 0; i < 128; i++) { // every byte, including reserved/padding
    const d = Buffer.from(good().data); d[i] ^= 1;
    assert.equal(bad((a) => ({...a, data: d})).ok, false, `offset ${i}`);
  }
  assert.equal(bad((a) => ({...a, data: genesisAccountVector(bump - 1)})).ok, false); // wrong bump
});
test('assertCluster refuses a wrong genesis hash', async () => {
  const client = {genesisHash: async () => c.GENESIS_HASH.mainnet};
  await c.assertCluster(client, 'mainnet');
  await assert.rejects(c.assertCluster(client, 'devnet'), /does not match devnet/);
  await assert.rejects(c.assertCluster(client, 'testnet'), /Unknown cluster/);
});
test('rpc wrapper decodes base64 account data and surfaces RPC errors', async () => {
  const data = genesisAccountVector(bump);
  const ok = async () => ({ok: true, json: async () => ({result: {context: {slot: 9}, value: {owner: prog, executable: false, lamports: 5, data: [data.toString('base64'), 'base64']}}})});
  const a = await c.rpc('http://x', ok).account('p');
  assert.ok(Buffer.from(a.data).equals(data)); assert.equal(a.slot, 9);
  const err = async () => ({ok: true, json: async () => ({error: {message: 'boom'}})});
  await assert.rejects(c.rpc('http://x', err).genesisHash(), /boom/);
});
