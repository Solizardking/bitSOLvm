import {parseBitmapReference} from './bitmap.mjs';

const ORIGIN = 'https://mempool.space';
const hash = value => typeof value === 'string' && value.length === 64 && /^[a-f0-9]+$/.test(value);

async function read(fetcher, path, signal, cap) {
  const response = await fetcher(ORIGIN + '/api' + path, {
    method: 'GET', signal, credentials: 'omit', redirect: 'error',
    cache: 'no-store', referrerPolicy: 'no-referrer',
  });
  if (!response.ok || !response.body) throw Error('Bitcoin source unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true,ignoreBOM:true});
  let size = 0, body = '';
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) return body + decoder.decode();
      size += value.byteLength;
      if (size > cap) throw Error('Oversized Bitcoin response');
      body += decoder.decode(value,{stream:true});
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

const fromHex = hex => Uint8Array.from(hex.match(/../g), x => parseInt(x,16)).reverse();
const toHex = bytes => Array.from(bytes).reverse().map(x => x.toString(16).padStart(2,'0')).join('');

async function matchesRoot(txid, branch, index, width, root) {
  let node = fromHex(txid), used = 0;
  while (width > 1) {
    const sibling = branch[used++];
    if (!hash(sibling)) return false;
    const rightmostUnpaired = index % 2 === 0 && index + 1 === width;
    if (rightmostUnpaired && sibling !== toHex(node)) return false;
    const other = fromHex(sibling);
    const pair = new Uint8Array(64);
    pair.set(index % 2 ? other : node,0);
    pair.set(index % 2 ? node : other,32);
    const first = await globalThis.crypto.subtle.digest('SHA-256',pair);
    node = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',first));
    index = Math.floor(index / 2);
    width = Math.ceil(width / 2);
  }
  return used === branch.length && toHex(node) === root;
}

// A parcel proves inclusion relative to the explorer-reported root only.
// This does not validate Bitcoin consensus, inscriptions, or ownership.
export async function inspectBitmapPosition(reference, fetcher = globalThis.fetch) {
  const ref = parseBitmapReference(reference);
  const result = {...ref, source:ORIGIN, status:'unavailable', blockHash:null,
    transactionCount:null, transactionId:null, merkleRoot:null, observedAt:null};
  const signal = AbortSignal.timeout(8000);
  const get = (path,cap) => read(fetcher,path,signal,cap);
  try {
    const blockHash = (await get('/block-height/'+ref.blockHeight,96)).trim();
    if (!hash(blockHash)) return result;
    const block = JSON.parse(await get('/block/'+blockHash,4096));
    if (block.id !== blockHash || block.height !== ref.blockHeight ||
        !hash(block.merkle_root) || !Number.isSafeInteger(block.tx_count) ||
        block.tx_count < 1 || block.tx_count > 1000000) return result;
    Object.assign(result,{blockHash,transactionCount:block.tx_count,merkleRoot:block.merkle_root,
      observedAt:new Date().toISOString(),status:'block-reported'});
    if (ref.kind === 'district') return result;
    if (ref.transactionIndex >= block.tx_count) return {...result,status:'out-of-range'};
    const index = ref.transactionIndex;
    const txid = (await get('/block/'+blockHash+'/txid/'+index,96)).trim();
    if (!hash(txid)) return {...result,status:'parcel-unverified'};
    const proof = JSON.parse(await get('/tx/'+txid+'/merkle-proof',4096));
    if (proof.block_height !== ref.blockHeight || proof.pos !== index ||
        !Array.isArray(proof.merkle) || proof.merkle.length > 20 ||
        !await matchesRoot(txid,proof.merkle,index,block.tx_count,block.merkle_root)) {
      return {...result,status:'parcel-unverified'};
    }
    return {...result,status:'parcel-root-matched',transactionId:txid};
  } catch {
    return result.blockHash && ref.kind === 'parcel' ? {...result,status:'parcel-unverified'} : result;
  }
}
