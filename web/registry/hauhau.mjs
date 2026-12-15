export const MODEL_ID = '6c6b8fa6ab3f393c7dcc34f74d29c2398fc9a385297054616e4df0fbff2ee03f';
export const COMMIT_TXID = '1258a88d4059832e4f75173e41a400b389edf4012d519fc04cbe0eedb9125768';
export const REVEAL_TXID = 'ac72badc9852b16f51f29e8025153962306882c5e8345ba26cd6aac7ef83aa44';
export const INSCRIPTION_ID = REVEAL_TXID + 'i0';
export const CONTENT_TYPE = 'text/plain;charset=utf-8';
export const MEMPOOL_TX_URL = 'https://mempool.space/api/tx/' + REVEAL_TXID;
export const EXACT_BODY = JSON.stringify({p:'bitsolvm',v:1,op:'register',kind:'model',id:MODEL_ID},null,2);
const key='7d2e73c30cac34aeabd8558e0d28c6592beba55efc783fd8840dc15f3fcf4f3e';
const prefix='20'+key+'ac0063036f7264010118746578742f706c61696e3b636861727365743d7574662d38004c92';
const bodyHex=Array.from(new TextEncoder().encode(EXACT_BODY),b=>b.toString(16).padStart(2,'0')).join('');
export async function verifyHauhauReveal(tx) {
  const input=Array.isArray(tx?.vin)&&tx.vin.length===1?tx.vin[0]:null;
  const w=input?.witness;
  if(tx?.txid!==REVEAL_TXID||input?.txid!==COMMIT_TXID||input?.vout!==0||
    !Array.isArray(w)||w.length!==3||!/^[0-9a-f]{128}$/.test(w[0]??'')||
    w[1]!==prefix+bodyHex+'68'||w[2]!=='c0'+key) throw Error('Pinned HauHau Ordinals witness did not match');
  const s=tx.status;
  const base={inscriptionId:INSCRIPTION_ID,modelId:MODEL_ID,payloadBytes:bodyHex.length/2,
    contentType:CONTENT_TYPE,witnessMatched:true,metaprotocolTag:null,taggedRegistration:false,
    evidence:'explorer-witness-match',independentlyVerified:false};
  if(s?.confirmed===false)return {...base,state:'unconfirmed'};
  if(s?.confirmed===true&&Number.isSafeInteger(s.block_height)&&s.block_height>0&&
    /^[0-9a-f]{64}$/.test(s.block_hash??''))return {...base,state:'confirmed',blockHeight:s.block_height,blockHash:s.block_hash};
  throw Error('Invalid explorer confirmation status');
}
export async function readHauhauReveal(load=fetch){
  const r=await load(MEMPOOL_TX_URL,{signal:AbortSignal.timeout(7000),redirect:'error',
    credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
  if(!r.ok||!r.body)throw Error('Bitcoin source unavailable');
  const reader=r.body.getReader(), bytes=new Uint8Array(16384);
  let n=0, done=false;
  try{
    for(;;){const part=await reader.read();if(part.done){done=true;break;}
      if(n+part.value.byteLength>bytes.length)throw Error('Bitcoin response exceeds limit');
      bytes.set(part.value,n);n+=part.value.byteLength;
    }
    return await verifyHauhauReveal(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n))));
  }finally{if(!done)void reader.cancel().catch(()=>{});reader.releaseLock();}
}
