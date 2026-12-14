import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {finalize} from './bitcoin-boot-finalize.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
test('binds ordered fixture IDs, pins exact bytes, refuses overwrite and rejects bad input',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'boot-finalize-'));
  try{
    const chunks=['GGUFsample','payload'], ids=['a'.repeat(64)+'i0','b'.repeat(64)+'i0'];
    const t={format:'lean-ordinal-boot/v1',model:{format:'gguf',bytes:chunks.join('').length,sha256:sha(chunks.join(''))},chunks:chunks.map((b,index)=>({index,id:null,bytes:b.length,sha256:sha(b)}))};
    await writeFile(join(directory,'manifest.template.json'),JSON.stringify(t));
    for(let i=0;i<chunks.length;i++)await writeFile(join(directory,'chunk-00'+i+'.bin'),chunks[i]);
    const output=join(directory,'out.json'), args={directory,confirmedIds:ids,output};
    const result=await finalize(args);
    const out=await readFile(output,'utf8');assert.equal(sha(out),result.manifestSha256);
    assert.deepEqual(JSON.parse(out).chunks.map(c=>c.id),ids);
    await assert.rejects(finalize(args),{code:'EEXIST'});
    await assert.rejects(finalize({...args,confirmedIds:ids.slice(1)}),/one confirmed ID/);
    await assert.rejects(finalize({...args,confirmedIds:[ids[0],ids[0]]}),/repeated/);
    await assert.rejects(finalize({...args,confirmedIds:['not-an-id',ids[1]]}),/Invalid/);
    await writeFile(join(directory,'chunk-001.bin'),'PAYLOAD');
    await assert.rejects(finalize({...args,output:join(directory,'bad.json')}),/mismatch/);
  }finally{await rm(directory,{recursive:true,force:true});}
});
