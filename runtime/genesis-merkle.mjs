import { createHash } from 'node:crypto';
import { open, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { verifyRecipeBytes } from '../web/mainnet-recipe.mjs';

export const CHUNK_BYTES = 350000;
const digest = (...parts) => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest(); };
export function merkleRoot(leaves) {
  if (!leaves.length) throw Error('Empty tree');
  let level = leaves.map(x => Buffer.from(x));
  while (level.length > 1) {
    const next = [];
    for (let i=0;i<level.length;i+=2) next.push(digest(Buffer.from([1]),level[i],level[i+1] ?? level[i]));
    level = next;
  }
  return level[0].toString('hex');
}
export async function commitWeights(path, model) {
  if (!Number.isSafeInteger(model.size) || model.size < 1 || !/^[a-f0-9]{64}$/.test(model.sha256)) throw Error('Invalid model pin');
  const f = await open(path,'r');
  try {
    const st = await f.stat();
    if (!st.isFile() || st.size !== model.size) throw Error('Model size mismatch');
    const whole = createHash('sha256'), leaves = [], chunks = [];
    for (let offset=0;offset<model.size;) {
      const n = Math.min(CHUNK_BYTES, model.size-offset), b = Buffer.alloc(n);
      let read=0;
      while(read<n) {
        const {bytesRead} = await f.read(b,read,n-read,offset+read);
        if (!bytesRead) throw Error('Unexpected EOF');
        read += bytesRead;
      }
      whole.update(b);
      const index = chunks.length, header = Buffer.alloc(12);
      header.writeBigUInt64BE(BigInt(index)); header.writeUInt32BE(n,8);
      leaves.push(digest(Buffer.from([0]),header,b));
      chunks.push({index,bytes:n,sha256:digest(b).toString('hex')});
      offset+=n;
    }
    if ((await f.stat()).size !== model.size || whole.digest('hex') !== model.sha256) throw Error('Model digest mismatch');
    return {protocol:'bitsolvm/merkle/v1',model,chunkBytes:CHUNK_BYTES,root:merkleRoot(leaves),chunks,anchorStatus:'unanchored'};
  } finally { await f.close(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) throw Error('Usage: node runtime/genesis-merkle.mjs LOCAL_GGUF');
  const recipe = await verifyRecipeBytes(await readFile(new URL('../web/api/v1/mainnet-recipe.json',import.meta.url)));
  console.log(JSON.stringify(await commitWeights(process.argv[2],recipe.model),null,2));
}
