import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {reassemble} from './bitcoin-boot.mjs';

export async function demo() {
  const dir=await mkdtemp(join(tmpdir(),'bitsolvm-'));
  const input=join(dir,'fixture.gguf'), output=join(dir,'rebuilt.gguf');
  const bytes=Buffer.alloc(1185376,0x42);
  bytes.write('GGUF');
  let child;
  try {
    await writeFile(input,bytes);
    child=spawn(process.execPath,[fileURLToPath(new URL('./bitcoin-boot-fixture.mjs',import.meta.url)),input],{stdio:['ignore','pipe','inherit']});
    const exited=once(child,'exit');
    const lines=createInterface({input:child.stdout});
    const line=await Promise.race([once(lines,'line').then(([v])=>v),exited.then(()=>{throw Error('Fixture exited early');})]);
    lines.close();
    const meta=JSON.parse(line);
    const receipt=await reassemble({origin:meta.origin,manifestId:meta.manifestId,expectedManifestSha:meta.manifestSha,output});
    if (!(await readFile(output)).equals(bytes)) throw Error('Byte equality failed');
    return {mode:'synthetic-local-transport',bytes:receipt.bytes,chunks:receipt.chunks,sha256:createHash('sha256').update(bytes).digest('hex'),byteEqual:true,inference:false,bitcoin:false,proof:false};
  } finally {
    if(child && child.exitCode===null && child.signalCode===null) {
      const done=once(child,'exit'); child.kill(); await done;
    }
    await rm(dir,{recursive:true,force:true});
  }
}
if(process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]) {
  try {console.log(JSON.stringify(await demo(),null,2));}
  catch(e){console.error(e.message);process.exitCode=1;}
}
