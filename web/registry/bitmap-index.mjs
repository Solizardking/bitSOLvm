import {parseBitmapReference} from './bitmap.mjs';

const TRAC = 'https://bitmap.trac.network/socket.io/?EIO=4&transport=polling';
const ORD = 'https://ordinals.com';
const INDEX = 'TRAC Bitmap';
const validId = value => typeof value === 'string' && /^[a-f0-9]{64}i(?:0|[1-9][0-9]{0,9})$/.test(value) && !/\s/.test(value);
const validOutput = value => typeof value === 'string' && /^[a-f0-9]{64}:(?:0|[1-9][0-9]{0,9})$/.test(value) && !/\s/.test(value);
const validAddress = value => typeof value === 'string' && !/\s/.test(value) &&
  (/^bc1[ac-hj-np-z02-9]{11,87}$/.test(value) || /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(value));

async function read(fetcher, url, signal, limit, method = 'GET', body) {
  const response = await fetcher(url, {method, body, signal, credentials:'omit', cache:'no-store',
    redirect:'error', referrerPolicy:'no-referrer'});
  if (!response.ok || !response.body) throw new Error('Source unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let bytes = 0, text = '';
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > limit) throw new Error('Oversized response');
      text += decoder.decode(value,{stream:true});
    }
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function indexedClaim(fetcher, height, signal) {
  const base = TRAC + '&t=' + Date.now();
  const open = await read(fetcher,base,signal,8192);
  if (!open.startsWith('0')) throw Error('Wrong transport');
  const {sid} = JSON.parse(open.slice(1));
  if (typeof sid !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(sid) || /\s/.test(sid)) throw Error('Wrong session');
  const url = base + '&sid=' + sid;
  const send = body => read(fetcher,url,signal,8192,'POST',body);
  try {
    await send('40');
    const ack = await read(fetcher,url,signal,8192);
    if (!ack.split('\x1e').some(p => p.startsWith('40'))) throw Error('Connection not acknowledged');
    const callId = globalThis.crypto.randomUUID();
    await send('42' + JSON.stringify(['get',{func:'bitmap',args:[height],call_id:callId}]));
    for (let i = 0; i < 5; i++) {
      const batch = await read(fetcher,url,signal,8192);
      for (const packet of batch.split('\x1e')) {
        if (packet === '2') await send('3');
        if (!packet.startsWith('42')) continue;
        const [event,p] = JSON.parse(packet.slice(2));
        if (event !== 'response' || p?.call_id !== callId) continue;
        if (p.error || p.func !== 'bitmap' || !Array.isArray(p.args) ||
            p.args.length !== 1 || p.args[0] !== height || !validId(p.result?.inscription_id)) {
          throw Error('No usable index result');
        }
        return p.result.inscription_id;
      }
    }
    throw Error('No matching response');
  } finally {
    void send('1').catch(() => {});
  }
}

// Index selection is not independently replayed; owner is an explorer observation.
export async function lookupBitmapDistrict(reference, fetcher = globalThis.fetch) {
  const ref = parseBitmapReference(reference);
  const result = {reference, claimStatus:'unavailable', ownerStatus:'unavailable',
    inscriptionId:null, ownerAddress:null, output:null, independentlyVerified:false};
  if (ref.kind !== 'district') return {...result,claimStatus:'unsupported',ownerStatus:'unsupported'};
  const signal = AbortSignal.timeout(7000);
  try {
    const id = await indexedClaim(fetcher,ref.blockHeight,signal);
    Object.assign(result,{inscriptionId:id,claimStatus:'index-reported',claimSource:INDEX});
    const metadata = JSON.parse(await read(fetcher,ORD+'/r/inscription/'+id,signal,16384));
    if (metadata.id !== id || metadata.delegate !== null || !Number.isSafeInteger(metadata.height) ||
        metadata.height < ref.blockHeight || !/^text\/plain(?:\s*;.*)?$/i.test(metadata.content_type ?? '')) {
      return {...result,claimStatus:'mismatch'};
    }
    const body = await read(fetcher,ORD+'/content/'+id,signal,96);
    if (body !== reference) return {...result,claimStatus:'mismatch'};
    result.claimStatus = 'index-reported-content-matched';
    if (validOutput(metadata.output) && !metadata.output.startsWith('0'.repeat(64) + ':') &&
        validAddress(metadata.address) && typeof metadata.satpoint === 'string' &&
        metadata.satpoint.startsWith(metadata.output + ':') &&
        /^(?:0|[1-9][0-9]{0,19})$/.test(metadata.satpoint.slice(metadata.output.length+1)) && !/\s/.test(metadata.satpoint)) {
      Object.assign(result,{ownerStatus:'explorer-reported',ownerAddress:metadata.address,
        output:metadata.output,ownerSource:'ordinals.com',observedAt:new Date().toISOString()});
    }
  } catch {
    // Do not turn an outage or empty result into a claim of non-ownership.
  }
  return result;
}
