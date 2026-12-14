import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { commitWeights, CHUNK_BYTES } from './genesis-merkle.mjs';
test('deterministic three-chunk commitment and fail-closed pin', async () => {
 const dir = await mkdtemp(join(tmpdir(),'bitsolvm-merkle-'));
 try {
  const path = join(dir,'fixture.gguf'), b = Buffer.alloc(CHUNK_BYTES*2+17,42);
  const model = {size:b.length,sha256:createHash('sha256').update(b).digest('hex')};
  await writeFile(path,b);
  const a = await commitWeights(path,model);
  assert.deepEqual(a,await commitWeights(path,model));
  assert.deepEqual(a.chunks.map(c=>c.bytes),[CHUNK_BYTES,CHUNK_BYTES,17]);
  assert.equal(a.anchorStatus,'unanchored');
  b[0]^=1; await writeFile(path,b);
  await assert.rejects(commitWeights(path,model),/digest mismatch/);
 } finally { await rm(dir,{recursive:true,force:true}); }
});
