import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { reassemble } from './bitcoin-boot.mjs';

const id=n=>n.toString(16).padStart(64,'0')+'i0';
const sha=b=>createHash('sha256').update(b).digest('hex');
const first=Buffer.from('GGUFabc');
const second=Buffer.from('defghi');
const manifest={format:'lean-ordinal-boot/v1',model:{format:'gguf',bytes:first.length+second.length,sha256:sha(Buffer.concat([first,second]))},chunks:[first,second].map((b,i)=>({index:i,id:id(i+2),bytes:b.length,sha256:sha(b)}))};
async function fixture(t, overrides={}, m=manifest) {
 const d=await mkdtemp(join(tmpdir(),'ord-boot-test-'));
 const raw=JSON.stringify(m);
 const entries={['/content/'+id(1)]:raw,['/content/'+id(2)]:first,['/content/'+id(3)]:second,...overrides};
 const calls=[];
 const server=http.createServer((req,res)=>{calls.push(req.url);const v=entries[req.url];if(v===undefined)res.writeHead(404).end();else if(v===302)res.writeHead(302,{location:'https://example.invalid/asset'}).end();else res.end(v);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 t.after(async()=>{server.closeAllConnections();await new Promise(r=>server.close(r));await rm(d,{recursive:true,force:true});});
 return {args:{origin:'http://127.0.0.1:'+server.address().port,manifestId:id(1),expectedManifestSha:sha(raw),output:join(d,'model.gguf')},calls};
}
test('cold cache uses only manifest and ordered /content/ requests',async t=>{const {args,calls}=await fixture(t);await reassemble(args);assert.deepEqual(await readFile(args.output),Buffer.concat([first,second]));assert.deepEqual(calls,[1,2,3].map(n=>'/content/'+id(n)));await assert.rejects(reassemble(args),/overwrite/);});
test('tampered chunk, oversized chunk and missing chunk never leave output',async t=>{for(const b of [Buffer.from('123456'),Buffer.from('1234567'),undefined]){const {args}=await fixture(t,{['/content/'+id(3)]:b});await assert.rejects(reassemble(args));await assert.rejects(access(args.output));}});
test('whole file digest is enforced even when per-chunk hashes match',async t=>{const {args}=await fixture(t,{}, {...manifest,model:{...manifest.model,sha256:'f'.repeat(64)}});await assert.rejects(reassemble(args),/Assembled/);await assert.rejects(access(args.output));});
test('no external endpoint, redirects, wrong manifest pin, or reordered chunks',async t=>{const a=await fixture(t,{['/content/'+id(2)]:302});await assert.rejects(reassemble(a.args));await assert.rejects(reassemble({...a.args,origin:'https://example.invalid'}),/loopback/);await assert.rejects(reassemble({...a.args,expectedManifestSha:'a'.repeat(64)}),/Manifest digest/);const b=await fixture(t,{}, {...manifest,chunks:[...manifest.chunks].reverse()});await assert.rejects(reassemble(b.args),/unordered/);});
