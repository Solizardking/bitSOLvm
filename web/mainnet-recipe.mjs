// Read-only BitSOLvm v1 receipt. These are code-reviewed pins, never URL inputs.
export const REVEAL_TXID = '2f3ce199b5c8e2f997cd77d8a28774d7c05fcaadaa9ebb1ce7653ccd68cc0fad';
export const INSCRIPTION_ID = REVEAL_TXID + 'i0';
export const RECIPE_SHA256 = '30d27aa99db059facb40e7f91e01b2ec7db3b1a97302c080a8b3380cf1a428de';
export const RECIPE_BYTES = 408;
export const MEMPOOL_TX_URL = 'https://mempool.space/api/tx/' + REVEAL_TXID;
export const RECEIPT_PATH = './api/v1/mainnet-recipe.json';

const SCRIPT_PREFIX = '207f187157b752ea0ce840273617f7df2cb33d5c825fe5cb10d75912162eb732a6ac0063036f72640101106170706c69636174696f6e2f6a736f6e004d9801';
const CONTROL = 'c07f187157b752ea0ce840273617f7df2cb33d5c825fe5cb10d75912162eb732a6';
const hex = /^(?:[0-9a-f]{2})+$/;
const decode = bytes => new TextDecoder('utf-8', {fatal:true}).decode(bytes);

export async function verifyRecipeBytes(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== RECIPE_BYTES) throw new Error('Unexpected recipe size');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const digest = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
  if (digest !== RECIPE_SHA256) throw new Error('Recipe SHA-256 mismatch');
  return JSON.parse(decode(bytes));
}

export async function verifyReveal(tx) {
  const input = Array.isArray(tx?.vin) && tx.vin.length === 1 ? tx.vin[0] : null;
  const witness = input?.witness;
  if (tx?.txid !== REVEAL_TXID || !Array.isArray(witness) || witness.length !== 3 ||
      typeof witness[0] !== 'string' || witness[0].length !== 128 || !hex.test(witness[0]) ||
      witness[2] !== CONTROL) throw new Error('Unexpected reveal transaction');
  const script = witness[1];
  // This one known script has one Ord envelope: OP_0 OP_IF "ord", the
  // application/json tag, one 408-byte push, and OP_ENDIF with no trailing data.
  if (typeof script !== 'string' || script.length !== SCRIPT_PREFIX.length + RECIPE_BYTES * 2 + 2 ||
      !script.startsWith(SCRIPT_PREFIX) || !script.endsWith('68') || !hex.test(script)) {
    throw new Error('Unexpected Ord witness envelope');
  }
  const body = script.slice(SCRIPT_PREFIX.length, -2);
  await verifyRecipeBytes(Uint8Array.from(body.match(/../g), x => Number.parseInt(x, 16)));
  const status = tx.status;
  if (status?.confirmed === false) return {state:'unconfirmed'};
  if (status?.confirmed === true && Number.isSafeInteger(status.block_height) &&
      status.block_height > 0 && typeof status.block_hash === 'string' &&
      /^[0-9a-f]{64}$/.test(status.block_hash)) {
    return {state:'confirmed', blockHeight:status.block_height, blockHash:status.block_hash};
  }
  throw new Error('Invalid confirmation status');
}

async function fetchBounded(url, limit, load) {
  const response = await load(url, {
    signal:AbortSignal.timeout(7000), redirect:'error', credentials:'omit',
    cache:'no-store', referrerPolicy:'no-referrer'
  });
  if (!response.ok || !response.body) throw new Error('Receipt source unavailable');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(limit);
  let size = 0;
  let complete = false;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) {
        complete = true;
        return bytes.slice(0, size);
      }
      if (size + value.byteLength > limit) throw new Error('Receipt source exceeds size limit');
      bytes.set(value, size);
      size += value.byteLength;
    }
  } finally {
    if (!complete) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function readPinnedRecipe(load = fetch) {
  return verifyRecipeBytes(await fetchBounded(RECEIPT_PATH, RECIPE_BYTES, load));
}

export async function readLiveReveal(load = fetch) {
  return verifyReveal(JSON.parse(decode(await fetchBounded(MEMPOOL_TX_URL, 16_384, load))));
}
