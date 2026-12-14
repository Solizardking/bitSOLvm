// Serve a local Ord-shaped rehearsal from an already reviewed, local GGUF.
// The synthetic IDs are NOT Bitcoin inscriptions. This process binds only to loopback.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
if (!process.argv[2]) throw Error('Usage: node bitcoin-boot-fixture.mjs /path/to/reviewed.gguf');
const bytes=await readFile(process.argv[2]);
if(bytes.length<4||bytes.length>32_000_000||bytes.subarray(0,4).toString()!=='GGUF')throw Error('Expected GGUF at most 32 MB');
const hash=b=>createHash('sha256').update(b).digest('hex');
const id=n=>n.toString(16).padStart(64,'0')+'i0';
const data=new Map();
const chunks=[];
for(let i=0;i<bytes.length;i+=350_000) {
 const b=bytes.subarray(i,i+350_000);
 if(b.length<4) throw Error('Final chunk under 4 bytes; choose another split');
 const index=chunks.length, key=id(index+2);
 chunks.push({index,id:key,bytes:b.length,sha256:hash(b)});
 data.set(key,b);
}
const m=Buffer.from(JSON.stringify({format:'lean-ordinal-boot/v1',model:{format:'gguf',bytes:bytes.length,sha256:hash(bytes)},chunks}));
data.set(id(1),m);
const server=http.createServer((req,res)=>{
 const b=req.method==='GET'&&req.url.startsWith('/content/')&&data.get(req.url.slice(9));
 if(!b) res.writeHead(404).end();
 else res.writeHead(200,{'content-length':b.length,'content-type':'application/octet-stream'}).end(b);
});
server.listen(0,'127.0.0.1',()=>console.log(JSON.stringify({origin:'http://127.0.0.1:'+server.address().port,manifestId:id(1),manifestSha:hash(m),modelSha:hash(bytes),chunks:chunks.length,bytes:bytes.length})));
