// Unsigned operator client for the BitSOLvm model registry (Genesis record only).
//
// Scope: derive the canonical model PDA, build the exact unsigned registration
// message, inspect a message before signing, simulate it, and validate account
// bytes read back at finalized commitment.
//
// This module holds no keys, never signs, and never broadcasts. Signing is the
// owner's job, in their own signer; attachSignature() only checks a signature
// the owner produced. Zero dependencies (Node >= 22).
import {createHash, createPublicKey, verify as edVerify} from 'node:crypto';
import {genesisAccountVector} from './registry-genesis-layout.mjs';

export const RECIPE_SHA256 = '30d27aa99db059facb40e7f91e01b2ec7db3b1a97302c080a8b3380cf1a428de';
export const MODEL_SEED = Buffer.from('model-v1', 'utf8');
export const ACCOUNT_BYTES = 128;
export const SYSTEM_PROGRAM = '11111111111111111111111111111111';
export const GENESIS_HASH = {
  mainnet: '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d',
  devnet: 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',
};
// Registration is the only instruction. One byte, value 0.
export const INSTRUCTION_DATA = Buffer.from([0]);

// ---- base58 ---------------------------------------------------------------
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58encode(bytes) {
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let s = '';
  while (n > 0n) { s = ALPHABET[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b === 0) s = '1' + s; else break; }
  return s;
}
export function b58decode(str) {
  if (typeof str !== 'string' || str.length === 0) throw Error('Invalid base58');
  let n = 0n;
  for (const c of str) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) throw Error('Invalid base58 character');
    n = n * 58n + BigInt(i);
  }
  let hex = n.toString(16);
  if (hex.length % 2) hex = '0' + hex;
  const body = n === 0n ? Buffer.alloc(0) : Buffer.from(hex, 'hex');
  let zeros = 0;
  for (const c of str) { if (c === '1') zeros++; else break; }
  return Buffer.concat([Buffer.alloc(zeros), body]);
}
export function address(str) {
  const b = b58decode(str);
  if (b.length !== 32) throw Error('Address must decode to 32 bytes');
  if (b58encode(b) !== str) throw Error('Non-canonical base58 address');
  return b;
}

// ---- ed25519 curve check (PDAs must be OFF the curve) ---------------------
const P = (1n << 255n) - 19n;
const D = (-121665n * modInv(121666n)) % P;
function modPow(b, e, m) {
  let r = 1n; b %= m;
  while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; }
  return r;
}
function modInv(a) { return modPow(((a % P) + P) % P, P - 2n, P); }
export function isOnCurve(bytes) {
  if (bytes.length !== 32) throw Error('Expected 32 bytes');
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? bytes[i] & 0x7f : bytes[i]);
  y %= P;
  const y2 = (y * y) % P;
  const u = (y2 - 1n + P) % P;
  const v = (D * y2 + 1n) % P;
  const x2 = (u * modInv(v)) % P;
  if (x2 === 0n) return true;
  return modPow(x2, (P - 1n) / 2n, P) === 1n; // Euler criterion: x2 is a square
}

// ---- PDA ------------------------------------------------------------------
const sha256 = (...parts) => createHash('sha256').update(Buffer.concat(parts)).digest();
export function recipeSeed(recipeHex = RECIPE_SHA256) {
  // The seed is the 32 DECODED bytes, never the hex string.
  if (!/^[0-9a-f]{64}$/.test(recipeHex)) throw Error('Recipe hash must be 64 lowercase hex chars');
  return Buffer.from(recipeHex, 'hex');
}
export function findProgramAddress(seeds, programId) {
  for (const s of seeds) if (s.length > 32) throw Error('Seed too long');
  for (let bump = 255; bump >= 0; bump--) {
    const h = sha256(...seeds, Buffer.from([bump]), programId, Buffer.from('ProgramDerivedAddress'));
    if (!isOnCurve(h)) return {pda: h, bump};
  }
  throw Error('No viable bump');
}
export function deriveModelPda(programIdStr) {
  const programId = address(programIdStr);
  if (programIdStr === SYSTEM_PROGRAM) throw Error('Program ID cannot be the System Program');
  const {pda, bump} = findProgramAddress([MODEL_SEED, recipeSeed()], programId);
  return {programId: programIdStr, pda: b58encode(pda), bump};
}

// ---- legacy message -------------------------------------------------------
// Fixed shape: 1 signer (payer). Keys: [payer(w,s), pda(w), system(r), program(r)].
const HEADER = Buffer.from([1, 0, 2]);
const IX_ACCOUNTS = Buffer.from([0, 1, 2]);
export function buildRegisterMessage({programId, payer, blockhash}) {
  const {pda} = deriveModelPda(programId);
  if (payer === programId || payer === pda || payer === SYSTEM_PROGRAM) throw Error('Payer must be a distinct wallet address');
  return Buffer.concat([
    HEADER,
    Buffer.from([4]),
    address(payer), address(pda), address(SYSTEM_PROGRAM), address(programId),
    address(blockhash),
    Buffer.from([1]),
    Buffer.from([3]), Buffer.from([IX_ACCOUNTS.length]), IX_ACCOUNTS,
    Buffer.from([INSTRUCTION_DATA.length]), INSTRUCTION_DATA,
  ]);
}
// Strict parse of a message the owner is about to sign. Anything off-shape throws.
export function inspectMessage(message, {programId, payer} = {}) {
  const m = Buffer.from(message);
  const fail = (why) => { throw Error('Message rejected: ' + why); };
  if (m.length !== 3 + 1 + 4 * 32 + 32 + 1 + 1 + 1 + 3 + 1 + 1) fail('unexpected length / not a legacy single-instruction message');
  if (!m.subarray(0, 3).equals(HEADER)) fail('header must be 1 signer, 0 readonly-signed, 2 readonly-unsigned');
  if (m[3] !== 4) fail('must carry exactly 4 accounts');
  const k = (i) => b58encode(m.subarray(4 + 32 * i, 36 + 32 * i));
  const [feePayer, pda, system, program] = [k(0), k(1), k(2), k(3)];
  const blockhash = b58encode(m.subarray(132, 164));
  const ix = m.subarray(164);
  if (!ix.equals(Buffer.from([1, 3, 3, 0, 1, 2, 1, 0]))) fail('instruction must be program[3], accounts [0,1,2], data 00');
  if (system !== SYSTEM_PROGRAM) fail('third account must be the System Program');
  if (programId !== undefined && program !== programId) fail('program ID mismatch');
  if (payer !== undefined && feePayer !== payer) fail('payer mismatch');
  const expected = deriveModelPda(program);
  if (pda !== expected.pda) fail('second account is not the canonical model PDA for this program');
  if (feePayer === pda || feePayer === program || feePayer === system) fail('payer must be a distinct wallet');
  return {programId: program, payer: feePayer, pda, bump: expected.bump, blockhash};
}

// ---- owner signing boundary -----------------------------------------------
const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');
export function verifySignature(message, signature, signerAddress) {
  const key = createPublicKey({key: Buffer.concat([SPKI_ED25519, address(signerAddress)]), format: 'der', type: 'spki'});
  return edVerify(null, Buffer.from(message), key, Buffer.from(signature));
}
// Wire transaction = compact-u16(1) + 64-byte signature + message. The owner's
// signature must verify against the payer in the message; no key is touched.
export function attachSignature(message, signature) {
  const sig = Buffer.from(signature);
  if (sig.length !== 64) throw Error('Signature must be 64 bytes');
  const info = inspectMessage(message);
  if (!verifySignature(message, sig, info.payer)) throw Error('Signature does not verify for the payer over this message');
  return Buffer.concat([Buffer.from([1]), sig, Buffer.from(message)]);
}
export function unsignedTransaction(message) {
  inspectMessage(message);
  return Buffer.concat([Buffer.from([1]), Buffer.alloc(64), Buffer.from(message)]);
}

// ---- account validation (finalized readback) ------------------------------
// `acct` is a getAccountInfo value: {owner, executable, lamports, data(Buffer)}.
export function validateRegistryAccount(acct, {programId, minRentLamports} = {}) {
  const errors = [];
  const {pda, bump} = deriveModelPda(programId);
  if (!acct) return {ok: false, pda, bump, errors: ['account does not exist']};
  if (acct.owner !== programId) errors.push(`owner ${acct.owner} is not ${programId}`);
  if (acct.executable) errors.push('account is executable');
  const data = Buffer.from(acct.data);
  if (data.length !== ACCOUNT_BYTES) errors.push(`length ${data.length} is not ${ACCOUNT_BYTES}`);
  else if (!data.equals(genesisAccountVector(bump))) {
    const at = [...data].findIndex((b, i) => b !== genesisAccountVector(bump)[i]);
    errors.push(`bytes differ from the expected record, first at offset ${at}`);
  }
  if (minRentLamports !== undefined && acct.lamports < minRentLamports) errors.push('not rent exempt');
  return {
    ok: errors.length === 0, pda, bump, errors,
    accountSha256: data.length ? sha256(data).toString('hex') : null,
  };
}

// ---- read-only RPC --------------------------------------------------------
export function rpc(url, fetchImpl = fetch) {
  let id = 0;
  const call = async (method, params) => {
    const r = await fetchImpl(url, {method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({jsonrpc: '2.0', id: ++id, method, params})});
    if (!r.ok) throw Error(`RPC HTTP ${r.status}`);
    const j = await r.json();
    if (j.error) throw Error(`RPC ${method}: ${j.error.message}`);
    return j.result;
  };
  return {
    call,
    genesisHash: () => call('getGenesisHash', []),
    latestBlockhash: () => call('getLatestBlockhash', [{commitment: 'finalized'}]).then((r) => r.value),
    rentExemption: (n = ACCOUNT_BYTES) => call('getMinimumBalanceForRentExemption', [n]),
    async account(addr, commitment = 'finalized') {
      const r = await call('getAccountInfo', [addr, {encoding: 'base64', commitment}]);
      if (!r.value) return null;
      return {...r.value, data: Buffer.from(r.value.data[0], 'base64'), slot: r.context.slot};
    },
    async simulate(message) {
      const tx = unsignedTransaction(message).toString('base64');
      return (await call('simulateTransaction', [tx, {encoding: 'base64', sigVerify: false,
        replaceRecentBlockhash: false, commitment: 'confirmed', accounts: {encoding: 'base64', addresses: [inspectMessage(message).pda]}}])).value;
    },
    signatureStatus: (sig) => call('getSignatureStatuses', [[sig], {searchTransactionHistory: true}]).then((r) => r.value[0]),
  };
}

// Refuse to talk to the wrong cluster, or to anything but a known one.
export async function assertCluster(client, cluster) {
  const expected = GENESIS_HASH[cluster];
  if (!expected) throw Error(`Unknown cluster ${cluster}`);
  const got = await client.genesisHash();
  if (got !== expected) throw Error(`Genesis hash ${got} does not match ${cluster} (${expected})`);
}
