import {createHash} from 'node:crypto';
import {open,link,mkdtemp,rm} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateManifest} from './bitcoin-boot.mjs';
const sha=data=>createHash('sha256').update(data).digest('hex');

async function readBounded(path,limit){
  const f=await open(path,'r');
  try{
    const buffer=Buffer.alloc(limit+1);
    let used=0;
    while(used<buffer.length){
      const {bytesRead}=await f.read(buffer,used,buffer.length-used,used);
      if(!bytesRead)return buffer.subarray(0,used);
      used+=bytesRead;
    }
    throw Error('Input exceeds byte cap: '+path);
  }finally{await f.close();}
}

// IDs must come from the operator’s own confirmed Ord readback.
// This offline function does not itself establish network or confirmation.
export async function finalize({directory,confirmedIds,output}){
  const template=JSON.parse((await readBounded(join(directory,'manifest.template.json'),64000)).toString('utf8'));
  if(!Array.isArray(template?.chunks)||!Array.isArray(confirmedIds)||
      confirmedIds.length!==template.chunks.length||template.chunks.some(c=>c?.id!==null))
    throw Error('Expected one confirmed ID per unbound chunk, in exact order');
  const m=validateManifest({format:template.format,model:template.model,chunks:template.chunks.map((c,i)=>({
    index:c.index,id:confirmedIds[i],bytes:c.bytes,sha256:c.sha256
  }))});
  const model=createHash('sha256');
  for(const c of m.chunks){
    const b=await readBounded(join(directory,'chunk-'+String(c.index).padStart(3,'0')+'.bin'),c.bytes);
    if(b.length!==c.bytes||sha(b)!==c.sha256||(c.index===0&&b.subarray(0,4).toString()!=='GGUF'))
      throw Error('Chunk evidence mismatch at '+c.index);
    model.update(b);
  }
  if(model.digest('hex')!==m.model.sha256)throw Error('Model digest mismatch');
  const publication=JSON.stringify(m,null,2)+'\n';
  const target=resolve(output), tmp=await mkdtemp(join(dirname(target),'.lean-manifest-'));
  try {
    const path=join(tmp,'manifest.json'), f=await open(path,'wx',0o600);
    try{await f.writeFile(publication);}finally{await f.close();}
    await link(path,target);
  }finally{await rm(tmp,{recursive:true,force:true});}
  return {manifestSha256:sha(publication),modelSha256:m.model.sha256,bytes:m.model.bytes,chunks:m.chunks.length};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [directory,idsFile,output]=process.argv.slice(2);
  try{if(!directory||!idsFile||!output)throw Error('Usage: node bitcoin-boot-finalize.mjs PACK_DIR CONFIRMED_IDS.json NEW_MANIFEST.json');
    const confirmedIds=JSON.parse((await readBounded(idsFile,10000)).toString('utf8'));
    console.log(JSON.stringify(await finalize({directory,confirmedIds,output})));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
