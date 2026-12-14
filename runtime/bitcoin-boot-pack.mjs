// Offline packer. Writes candidate chunks, never a transaction or an inscription ID.
import { createHash } from 'node:crypto';
import { lstat, mkdir, open, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const [input, out] = process.argv.slice(2);
if (!input || !out) throw Error('Usage: node bitcoin-boot-pack.mjs VERIFIED_MODEL.gguf NEW_OUTPUT_DIR');
const st = await lstat(input);
if (!st.isFile() || st.size < 4 || st.size > 32_000_000) throw Error('Expected a regular GGUF with a 32 MB cap');
const f = await open(input,'r');
const sha = b => createHash('sha256').update(b).digest('hex');
try {
  const all = await f.readFile();
  if (all.length !== st.size || all.subarray(0,4).toString() !== 'GGUF') throw Error('Invalid or changed GGUF');
  await mkdir(out, {mode:0o700});
  const manifest = {format:'lean-ordinal-boot/v1',model:{format:'gguf',bytes:all.length,sha256:sha(all)},chunks:[]};
  for(let off=0; off<all.length;) {
    const rest=all.length-off;
    const n=(rest>350_000 && rest-350_000<4)?rest:Math.min(rest,350_000);
    const b=all.subarray(off,off+n), index=manifest.chunks.length;
    const name='chunk-'+String(index).padStart(3,'0')+'.bin';
    await writeFile(join(out,name),b,{flag:'wx',mode:0o600});
    manifest.chunks.push({index,id:null,bytes:b.length,sha256:sha(b)});
    off+=n;
  }
  await writeFile(join(out,'manifest.template.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({chunks:manifest.chunks.length,model:manifest.model,manifest:'template; fill only confirmed inscription IDs'}));
} finally { await f.close(); }
