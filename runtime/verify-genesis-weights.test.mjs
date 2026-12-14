import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { verifyWeights } from './verify-genesis-weights.mjs';

test('local weight verifier accepts exact bytes and rejects mutations', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bitsolvm-'));
  try {
    const path = join(dir, 'fixture.gguf');
    const bytes = Buffer.from('GGUF synthetic fixture');
    const model = {size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex')};
    await writeFile(path, bytes);
    assert.equal((await verifyWeights(path, model)).status, 'byte-integrity-pass');
    bytes[5] ^= 1;
    await writeFile(path, bytes);
    await assert.rejects(verifyWeights(path, model), /digest mismatch/);
    await writeFile(path, bytes.subarray(0, 4));
    await assert.rejects(verifyWeights(path, model), /size mismatch/);
  } finally { await rm(dir, {recursive:true, force:true}); }
});
