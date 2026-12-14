const lengths=[350000,350000,350000,135376];
const pins=['18597e697df2523d69643ebe8e8ad3bf1fb18042695fee8ecc6547d3a6902ce8','82fce2cd7e31071167af170c411eb5d0aa03671d2f7a5fb9f127410a9cdd0fe6','82fce2cd7e31071167af170c411eb5d0aa03671d2f7a5fb9f127410a9cdd0fe6','c78c0a8ed7abf21460849bcf26e1bc7be3060e082d2986bc5c90364fe2c7da03'];
const modelPin='65ba98d7b0471a0ffb4e61d8ff50f8433b59530fcfd868c6acec3c32374b5dae';
async function sha(bytes){return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
export async function rehearse(onChunk=()=>{}) {
  const assembled=new Uint8Array(1185376);
  let offset=0;
  for(let i=0;i<lengths.length;i++){
    const chunk=new Uint8Array(lengths[i]).fill(0x42);
    if(i===0)chunk.set([71,71,85,70]);
    if(await sha(chunk)!==pins[i])throw Error('Chunk digest mismatch');
    assembled.set(chunk,offset);offset+=chunk.length;
    onChunk(i+1,pins[i]);
  }
  const digest=await sha(assembled);
  if(offset!==assembled.length||digest!==modelPin)throw Error('Reassembly mismatch');
  return {mode:'synthetic-browser-transport',bytes:offset,chunks:4,sha256:digest,byteIntegrity:true,bitcoin:false,inference:false,proof:false};
}
