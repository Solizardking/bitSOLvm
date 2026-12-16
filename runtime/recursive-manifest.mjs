// Recursive boot manifests with bounded traversal.
//
// A v1 manifest (lean-ordinal-boot/v1) is a leaf: it lists its own chunks.
// A v2 manifest (lean-ordinal-boot/v2) lists ordered `parts`; each part is
// either an inline chunk or a reference to another manifest (v1 or v2)
// pinned by the SHA-256 of its exact raw bytes. Resolving a v2 root
// flattens the tree depth-first, in listed order, into the same ordered
// chunk list a v1 manifest would have produced.
//
// Bounds (all fail closed, before any chunk payload is fetched):
//   depth <= 4, manifests <= 16, chunks <= 96, total bytes <= 32,000,000,
//   one manifest's raw bytes <= 64,000, parts per manifest <= 32.
// A manifest id may appear at most once in the whole tree (cycles and
// diamond repeats are both rejected), and a chunk inscription id may
// appear at most once across all leaves. Every referenced manifest must
// match its pinned digest before it is parsed. The root may carry the
// model descriptor; when it does, the flattened totals must match it
// exactly. A digest proves byte integrity relative to a pin, not model
// safety or authorship. This module never writes files and never fetches
// chunk payloads; the CLI at the bottom only reads manifests from a
// loopback ord origin, mirroring bitcoin-boot.mjs.
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const RECURSIVE_LIMITS = Object.freeze({
  maxDepth: 4, maxManifests: 16, maxChunks: 96, maxBytes: 32_000_000,
  maxManifestBytes: 64_000, maxParts: 32, maxChunkBytes: 384_000,
});

const validId = v => typeof v === 'string' && /^[a-f0-9]{64}i(?:0|[1-9][0-9]{0,9})$/.test(v);
const validHash = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function validateModel(model) {
  if (model?.format !== 'gguf' || !validHash(model.sha256) ||
      !Number.isSafeInteger(model.bytes) || model.bytes < 4 || model.bytes > RECURSIVE_LIMITS.maxBytes)
    throw Error('Invalid model descriptor in recursive manifest');
  return model;
}

function validateChunkShape(c) {
  if (!validId(c?.id) || !validHash(c.sha256) || !Number.isSafeInteger(c.bytes) ||
      c.bytes < 4 || c.bytes > RECURSIVE_LIMITS.maxChunkBytes)
    throw Error('Invalid chunk part in recursive manifest');
}

// Validates one manifest document. Returns {kind:'leaf'|'node', ...}.
// Leaf totals are checked against the leaf's own model descriptor, as in
// bitcoin-boot.mjs validateManifest.
export function validateManifestNode(m, { isRoot = false } = {}) {
  if (m?.format === 'lean-ordinal-boot/v1') {
    validateModel(m.model);
    if (!Array.isArray(m.chunks) || m.chunks.length < 1 || m.chunks.length > RECURSIVE_LIMITS.maxChunks)
      throw Error('Invalid or oversized boot manifest');
    let bytes = 0;
    const ids = new Set();
    for (const [i, c] of m.chunks.entries()) {
      if (c?.index !== i || ids.has(c.id)) throw Error('Invalid, repeated or unordered chunk');
      validateChunkShape(c);
      ids.add(c.id); bytes += c.bytes;
    }
    if (bytes !== m.model.bytes) throw Error('Manifest length mismatch');
    return { kind: 'leaf', model: m.model, chunks: m.chunks };
  }
  if (m?.format !== 'lean-ordinal-boot/v2') throw Error('Unknown manifest format');
  if (!Array.isArray(m.parts) || m.parts.length < 1 || m.parts.length > RECURSIVE_LIMITS.maxParts)
    throw Error('Invalid or oversized recursive manifest parts');
  if (m.model !== undefined) validateModel(m.model);
  if (isRoot && m.model === undefined) throw Error('Recursive root manifest must carry the model descriptor');
  for (const p of m.parts) {
    if (p?.kind === 'chunk') validateChunkShape(p);
    else if (p?.kind === 'manifest') {
      if (!validId(p.id) || !validHash(p.sha256)) throw Error('Invalid manifest reference (id + sha256 pin required)');
    } else throw Error('Unknown recursive manifest part kind');
  }
  return { kind: 'node', model: m.model ?? null, parts: m.parts };
}

// readManifest(id) must return the manifest's exact raw bytes
// (Buffer, Uint8Array, ArrayBuffer, or a utf8 string).
export async function resolveRecursiveManifest({ rootId, expectedRootSha, readManifest }) {
  if (!validId(rootId)) throw Error('Invalid root manifest id');
  if (expectedRootSha !== undefined && !validHash(expectedRootSha)) throw Error('Invalid root manifest hash pin');
  if (typeof readManifest !== 'function') throw Error('A readManifest(id) function is required');
  const seenManifests = new Set();
  const seenChunks = new Set();
  const manifests = [];
  const chunks = [];
  let totalBytes = 0, maxDepthSeen = 0;

  async function visit(id, pinnedSha, depth, path) {
    if (depth > RECURSIVE_LIMITS.maxDepth) throw Error('Recursive manifest depth exceeded at ' + id);
    if (seenManifests.has(id)) throw Error('Repeated or cyclic manifest reference: ' + id);
    if (manifests.length >= RECURSIVE_LIMITS.maxManifests) throw Error('Recursive manifest count exceeded');
    seenManifests.add(id);
    maxDepthSeen = Math.max(maxDepthSeen, depth);
    const rawInput = await readManifest(id);
    const raw = typeof rawInput === 'string' ? Buffer.from(rawInput, 'utf8') : Buffer.from(rawInput);
    if (raw.length < 1 || raw.length > RECURSIVE_LIMITS.maxManifestBytes) throw Error('Manifest size out of bounds: ' + id);
    const sha = digest(raw);
    if (pinnedSha !== undefined && sha !== pinnedSha) throw Error('Manifest digest mismatch: ' + id);
    let parsed;
    try { parsed = JSON.parse(raw.toString('utf8')); } catch { throw Error('Manifest is not valid JSON: ' + id); }
    const node = validateManifestNode(parsed, { isRoot: depth === 0 && parsed?.format === 'lean-ordinal-boot/v2' });
    manifests.push({ id, sha256: sha, depth, format: parsed.format });
    const via = [...path, id];
    const addChunk = c => {
      if (seenChunks.has(c.id)) throw Error('Repeated chunk across recursive manifests: ' + c.id);
      if (chunks.length >= RECURSIVE_LIMITS.maxChunks) throw Error('Recursive chunk count exceeded');
      totalBytes += c.bytes;
      if (totalBytes > RECURSIVE_LIMITS.maxBytes) throw Error('Recursive byte total exceeded');
      seenChunks.add(c.id);
      chunks.push({ index: chunks.length, id: c.id, sha256: c.sha256, bytes: c.bytes, via });
    };
    if (node.kind === 'leaf') { for (const c of node.chunks) addChunk(c); return node; }
    for (const p of node.parts) {
      if (p.kind === 'chunk') addChunk(p);
      else await visit(p.id, p.sha256, depth + 1, via);
    }
    return node;
  }

  const root = await visit(rootId, expectedRootSha, 0, []);
  const model = root.model ?? null;
  if (model && totalBytes !== model.bytes) throw Error('Recursive manifest length mismatch with model descriptor');
  return { rootId, rootSha: manifests[0].sha256, model, chunks, manifests,
           stats: { manifests: manifests.length, maxDepth: maxDepthSeen, chunks: chunks.length, bytes: totalBytes } };
}

async function cli(origin, rootId, expectedRootSha) {
  const u = new URL(origin);
  if (!['http:', 'https:'].includes(u.protocol) || !['127.0.0.1', '[::1]'].includes(u.hostname) ||
      u.username || u.password || u.pathname !== '/' || u.search || u.hash)
    throw Error('Use a loopback ord origin (127.0.0.1 or [::1])');
  const readManifest = async id => {
    const res = await fetch(u.origin + '/content/' + id, { redirect: 'error',
      signal: AbortSignal.timeout(10_000), headers: { 'accept-encoding': 'identity' } });
    if (!res.ok || !res.body) throw Error('Manifest unavailable: ' + id);
    const parts = []; let bytes = 0;
    for await (const c of res.body) { bytes += c.length; if (bytes > RECURSIVE_LIMITS.maxManifestBytes) throw Error('Manifest exceeds byte cap: ' + id); parts.push(c); }
    return Buffer.concat(parts, bytes);
  };
  console.log(JSON.stringify(await resolveRecursiveManifest({ rootId, expectedRootSha, readManifest }), null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [origin, rootId, expectedRootSha] = process.argv.slice(2);
  if (!origin || !rootId) {
    console.error('Usage: node recursive-manifest.mjs ORD_LOOPBACK_ORIGIN ROOT_MANIFEST_ID [ROOT_MANIFEST_SHA256]');
    process.exitCode = 2;
  } else {
    try { await cli(origin, rootId, expectedRootSha); }
    catch (e) { console.error(e.message); process.exitCode = 1; }
  }
}
