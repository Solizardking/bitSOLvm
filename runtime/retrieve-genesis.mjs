import { readFile, mkdtemp, rename, rm, writeFile, mkdir } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { verifyRecipeBytes } from '../web/mainnet-recipe.mjs';
import { commitWeights } from './genesis-merkle.mjs';

const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--download') throw Error('Usage: node runtime/retrieve-genesis.mjs --download NEW_OUTPUT_DIR (4.22 GB download)');
const recipe = await verifyRecipeBytes(await readFile(new URL('../web/api/v1/mainnet-recipe.json',import.meta.url)));
const model = recipe.model;
const url = new URL('https://huggingface.co/'+model.repo+'/resolve/'+model.revision+'/'+model.file);
const out = resolve(args[1]);
await mkdir(out,{mode:0o700});
const tmp = await mkdtemp(join(out,'.partial-'));
try {
 const response = await fetch(url,{signal:AbortSignal.timeout(4*60*60*1000)});
 if (!response.ok || !response.body) throw Error('Model retrieval failed: '+response.status);
 if (new URL(response.url).protocol !== 'https:') throw Error('HTTPS required');
 let bytes = 0;
 const limit = new Transform({transform(chunk,encoding,cb){
   bytes += chunk.length;
   if(bytes > model.size) return cb(Error('Download exceeds pinned size'));
   cb(null,chunk);
 }});
 const path = join(tmp,'model.gguf');
 await pipeline(Readable.fromWeb(response.body),limit,createWriteStream(path,{flags:'wx',mode:0o600}));
 if(bytes !== model.size) throw Error('Download size mismatch');
 const evidence = await commitWeights(path,model);
 await writeFile(join(tmp,'merkle.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx',mode:0o600});
 await rename(tmp,join(out,'verified'));
 console.log(JSON.stringify({status:'byte-integrity-pass',bytes,root:evidence.root,anchorStatus:'unanchored',limitations:['License and provenance not independently verified','No inference or Bitcoin transaction']}));
} catch(e) {
 await rm(tmp,{recursive:true,force:true});
 throw e;
}
