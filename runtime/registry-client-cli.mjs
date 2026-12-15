#!/usr/bin/env node
// Read-only / unsigned CLI for the BitSOLvm model registry. It never reads a
// keypair, never signs, and has no send command. See registry-client.mjs.
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import {deriveModelPda, buildRegisterMessage, inspectMessage, unsignedTransaction, attachSignature,
  validateRegistryAccount, rpc, assertCluster, b58decode, GENESIS_HASH} from './registry-client.mjs';

const {positionals: [cmd], values: v} = parseArgs({allowPositionals: true, options: {
  cluster: {type: 'string'}, rpc: {type: 'string'}, program: {type: 'string'}, payer: {type: 'string'},
  blockhash: {type: 'string'}, message: {type: 'string'}, signature: {type: 'string'},
  'allow-mainnet': {type: 'boolean', default: false},
}});
const need = (k) => v[k] ?? (() => { throw Error(`--${k} is required`); })();
const msgBytes = () => Buffer.from(/^[0-9a-zA-Z+/=]+$/.test(need('message')) ? need('message') : readFileSync(need('message'), 'utf8').trim(), 'base64');
const out = (o) => console.log(JSON.stringify(o, null, 2));
async function client() {
  const cluster = need('cluster');
  if (!GENESIS_HASH[cluster]) throw Error('--cluster must be devnet or mainnet');
  if (cluster === 'mainnet' && !v['allow-mainnet']) throw Error('mainnet refused: runbook gates not passed (needs --allow-mainnet after owner GO)');
  const c = rpc(need('rpc'));
  await assertCluster(c, cluster);
  return c;
}
try {
  switch (cmd) {
    case 'derive': out(deriveModelPda(need('program'))); break;
    case 'build': {
      const c = await client();
      const bh = v.blockhash ?? (await c.latestBlockhash()).blockhash;
      const message = buildRegisterMessage({programId: need('program'), payer: need('payer'), blockhash: bh});
      out({cluster: v.cluster, ...inspectMessage(message), messageBase64: message.toString('base64'),
        note: 'Unsigned. Verify with `inspect`, simulate, then sign in your own signer.'});
      break;
    }
    case 'inspect': out(inspectMessage(msgBytes(), {programId: v.program, payer: v.payer})); break;
    case 'simulate': {
      const c = await client();
      const m = msgBytes();
      const info = inspectMessage(m, {programId: v.program, payer: v.payer});
      const bal = await c.account(info.pda);
      if (bal) throw Error('PDA already exists; stop and verify it instead of re-registering');
      const sim = await c.simulate(m);
      out({...info, err: sim.err, unitsConsumed: sim.unitsConsumed, logs: sim.logs,
        rentLamports: await c.rentExemption(), simulatedAccount: sim.accounts?.[0] ?? null});
      break;
    }
    case 'attach': {
      const sig = need('signature');
      const tx = attachSignature(msgBytes(), /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(sig) ? b58decode(sig) : Buffer.from(sig, 'base64'));
      out({transactionBase64: tx.toString('base64'), note: 'Verified against the payer. Submit with your own tooling; this client never sends.'});
      break;
    }
    case 'unsigned-tx': out({transactionBase64: unsignedTransaction(msgBytes()).toString('base64')}); break;
    case 'verify': {
      const c = await client();
      const r = validateRegistryAccount(await c.account(deriveModelPda(need('program')).pda), {
        programId: need('program'), minRentLamports: await c.rentExemption()});
      out({cluster: v.cluster, commitment: 'finalized', ...r});
      process.exitCode = r.ok ? 0 : 2;
      break;
    }
    default: console.error('usage: derive|build|inspect|simulate|attach|unsigned-tx|verify  (see docs/REGISTRY-CLIENT.md)'); process.exitCode = 1;
  }
} catch (e) { console.error('error:', e.message); process.exitCode = 1; }
