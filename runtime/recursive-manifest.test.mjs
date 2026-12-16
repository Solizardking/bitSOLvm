import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolveRecursiveManifest, validateManifestNode, RECURSIVE_LIMITS } from './recursive-manifest.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
const id = n => String(n).padStart(64, '0') + 'i0';
const hash = n => String(n).padStart(64, 'a').slice(0, 64);
const chunk = (n, bytes = 8) => ({ id: id(n), sha256: hash(n), bytes });
const leafRaw = (chunks, modelBytes) => JSON.stringify({
  format: 'lean-ordinal-boot/v1',
  model: { format: 'gguf', sha256: hash(999), bytes: modelBytes },
  chunks: chunks.map((c, i) => ({ ...c, index: i })),
});
const nodeRaw = (parts, model) => JSON.stringify({
  format: 'lean-ordinal-boot/v2', ...(model ? { model } : {}), parts,
});
// Registers raw bytes under a fresh valid inscription-id shape and returns
// the manifest reference (id + digest pin) for them.
function registry() {
  const map = new Map(); let n = 10;
  return { map, reg(raw) { const fakeId = id(++n); map.set(fakeId, raw);
    return { kind: 'manifest', id: fakeId, sha256: sha(raw) }; },
    read: async i => { const raw = map.get(i); if (!raw) throw Error('missing manifest'); return raw; } };
}

test('flattens nested v2 -> v1 leaves depth-first in listed order', async () => {
  const r = registry();
  const rA = r.reg(leafRaw([chunk(1), chunk(2)], 16));
  const rB = r.reg(leafRaw([chunk(3)], 8));
  const rInner = r.reg(nodeRaw([rB, { kind: 'chunk', ...chunk(4) }]));
  const model = { format: 'gguf', sha256: hash(999), bytes: 32 };
  const rRoot = r.reg(nodeRaw([rA, rInner], model));
  const out = await resolveRecursiveManifest({ rootId: rRoot.id, expectedRootSha: rRoot.sha256, readManifest: r.read });
  assert.deepEqual(out.chunks.map(c => c.index), [0, 1, 2, 3]);
  assert.deepEqual(out.chunks.map(c => c.bytes), [8, 8, 8, 8]);
  assert.equal(out.stats.manifests, 4);
  assert.equal(out.stats.bytes, 32);
  assert.equal(out.chunks[3].via.length, 2); // root -> inner; chunk is a direct part of inner
  assert.equal(out.chunks[0].via.length, 2); // root -> leafA
});

test('root digest mismatch and child digest mismatch fail closed', async () => {
  const r = registry();
  const rLeaf = r.reg(leafRaw([chunk(1)], 8));
  await assert.rejects(resolveRecursiveManifest({ rootId: rLeaf.id, expectedRootSha: hash(7),
    readManifest: r.read }), /digest mismatch/);
  const rBad = r.reg(nodeRaw([{ kind: 'manifest', id: rLeaf.id, sha256: hash(7) }],
    { format: 'gguf', sha256: hash(999), bytes: 8 }));
  await assert.rejects(resolveRecursiveManifest({ rootId: rBad.id, readManifest: r.read }), /digest mismatch/);
});

test('diamond repeat of one manifest is rejected (repeat/cycle guard)', async () => {
  const r = registry();
  const rLeaf = r.reg(leafRaw([chunk(1)], 8));
  const rRoot = r.reg(nodeRaw([rLeaf, rLeaf], { format: 'gguf', sha256: hash(999), bytes: 16 }));
  await assert.rejects(resolveRecursiveManifest({ rootId: rRoot.id, readManifest: r.read }), /Repeated or cyclic/);
});

test('depth and chunk-count bounds fail closed', async () => {
  const r = registry();
  const model = { format: 'gguf', sha256: hash(999), bytes: 8 };
  let child = r.reg(leafRaw([chunk(1)], 8));
  for (let d = 0; d <= RECURSIVE_LIMITS.maxDepth; d++)
    child = r.reg(nodeRaw([child], d === RECURSIVE_LIMITS.maxDepth ? model : undefined));
  await assert.rejects(resolveRecursiveManifest({ rootId: child.id, readManifest: r.read }), /depth exceeded/);
  const many = n => Array.from({ length: n }, (_, i) => chunk(100 + i));
  const r1 = r.reg(leafRaw(many(RECURSIVE_LIMITS.maxChunks), 8 * RECURSIVE_LIMITS.maxChunks));
  const r2 = r.reg(leafRaw([chunk(500)], 8));
  const rRoot = r.reg(nodeRaw([r1, r2],
    { format: 'gguf', sha256: hash(999), bytes: 8 * (RECURSIVE_LIMITS.maxChunks + 1) }));
  await assert.rejects(resolveRecursiveManifest({ rootId: rRoot.id, readManifest: r.read }), /chunk count exceeded/);
});

test('duplicate chunk id across branches and model byte mismatch are rejected', async () => {
  const r = registry();
  const r1 = r.reg(leafRaw([chunk(1)], 8));
  const r2 = r.reg(leafRaw([chunk(1)], 8));
  const rRoot = r.reg(nodeRaw([r1, r2], { format: 'gguf', sha256: hash(999), bytes: 16 }));
  await assert.rejects(resolveRecursiveManifest({ rootId: rRoot.id, readManifest: r.read }), /Repeated chunk/);
  const rSolo = r.reg(nodeRaw([{ kind: 'chunk', ...chunk(9) }],
    { format: 'gguf', sha256: hash(999), bytes: 999 }));
  await assert.rejects(resolveRecursiveManifest({ rootId: rSolo.id, readManifest: r.read }), /length mismatch/);
});

test('node validation rejects unpinned references, unknown formats, model-less roots', () => {
  assert.throws(() => validateManifestNode({ format: 'lean-ordinal-boot/v2',
    parts: [{ kind: 'manifest', id: id(1) }] }, { isRoot: false }), /sha256 pin/);
  assert.throws(() => validateManifestNode({ format: 'nope' }), /Unknown manifest format/);
  assert.throws(() => validateManifestNode({ format: 'lean-ordinal-boot/v2',
    parts: [{ kind: 'chunk', ...chunk(1) }] }, { isRoot: true }), /must carry the model/);
});
