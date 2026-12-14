import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm, lstat } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { finished } from 'node:stream/promises';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';

const validId = v => typeof v === 'string' && /^[a-f0-9]{64}i(?:0|[1-9][0-9]{0,9})$/.test(v);
const validHash = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const MAX_CHUNK = 384_000, MAX_CHUNKS = 96, MAX_BYTES = 32_000_000;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

export function validateManifest(m) {
  if (m?.format !== 'lean-ordinal-boot/v1' || m.model?.format !== 'gguf' ||
      !validHash(m.model.sha256) || !Number.isSafeInteger(m.model.bytes) ||
      m.model.bytes < 4 || m.model.bytes > MAX_BYTES ||
      !Array.isArray(m.chunks) || m.chunks.length < 1 || m.chunks.length > MAX_CHUNKS)
    throw Error('Invalid or oversized boot manifest');
  const ids = new Set();
  let bytes = 0;
  for (const [i, c] of m.chunks.entries()) {
    if (c?.index !== i || !validId(c.id) || ids.has(c.id) || !validHash(c.sha256) ||
        !Number.isSafeInteger(c.bytes) || c.bytes < 4 || c.bytes > MAX_CHUNK)
      throw Error('Invalid, repeated or unordered chunk');
    ids.add(c.id); bytes += c.bytes;
  }
  if (bytes !== m.model.bytes) throw Error('Manifest length mismatch');
  return m;
}

function localOrigin(origin) {
  const u = new URL(origin);
  if (!['http:', 'https:'].includes(u.protocol) ||
      !['127.0.0.1', '[::1]'].includes(u.hostname) || u.username || u.password ||
      u.pathname !== '/' || u.search || u.hash) throw Error('Use a loopback ord origin (127.0.0.1 or [::1])');
  return u.origin;
}

async function readPayload(origin, id, cap) {
  if (!validId(id)) throw Error('Invalid inscription ID');
  const res = await fetch(origin + '/content/' + id, {
    redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { 'accept-encoding': 'identity' }
  });
  if (!res.ok || !res.body || (res.headers.get('content-encoding') ?? 'identity') !== 'identity') {
    await res.body?.cancel();
    throw Error('Content unavailable or encoded: ' + id);
  }
  const chunks = [];
  let bytes = 0;
  for await (const c of res.body) {
    bytes += c.length;
    if (bytes > cap) throw Error('Payload exceeds byte cap: ' + id);
    chunks.push(c);
  }
  return Buffer.concat(chunks, bytes);
}

export async function reassemble({ origin, manifestId, expectedManifestSha, output }) {
  origin = localOrigin(origin);
  if (expectedManifestSha !== undefined && !validHash(expectedManifestSha)) throw Error('Invalid manifest hash pin');
  const raw = await readPayload(origin, manifestId, 64_000);
  const manifestSha = digest(raw);
  if (expectedManifestSha && manifestSha !== expectedManifestSha) throw Error('Manifest digest mismatch');
  const m = validateManifest(JSON.parse(raw.toString('utf8')));
  output = resolve(output);
  const dest = await lstat(output).catch(e => e.code === 'ENOENT' ? undefined : Promise.reject(e));
  if (dest) throw Error('Refusing to overwrite existing output');
  const work = await mkdtemp(join(dirname(output), '.lean-boot-'));
  const tmp = join(work, 'verified.gguf');
  let stream;
  try {
    stream = createWriteStream(tmp, { flags:'wx', mode:0o600 });
    const writing = finished(stream);
    writing.catch(() => {});
    const assembled = createHash('sha256');
    for (const [i, c] of m.chunks.entries()) {
      const b = await readPayload(origin, c.id, c.bytes);
      if (b.length !== c.bytes || digest(b) !== c.sha256) throw Error('Chunk length or SHA-256 mismatch at index ' + i);
      if (i === 0 && b.subarray(0,4).toString() !== 'GGUF') throw Error('Missing GGUF header');
      assembled.update(b);
      if (!stream.write(b)) await once(stream, 'drain');
    }
    stream.end();
    await writing;
    if (assembled.digest('hex') !== m.model.sha256) throw Error('Assembled SHA-256 mismatch');
    // Hard-link the verified file into place atomically, without overwriting.
    const {link} = await import('node:fs/promises');
    await link(tmp, output);
    return { manifestId, manifestSha, modelSha: m.model.sha256, chunks:m.chunks.length, bytes:m.model.bytes, output };
  } finally {
    if (stream && !stream.closed) {
      const closed = once(stream, 'close').catch(() => {});
      stream.destroy();
      await closed;
    }
    await rm(work, { recursive:true, force:true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [origin, manifestId, output, expectedManifestSha] = process.argv.slice(2);
  if (!origin || !manifestId || !output) {
    console.error('Usage: node bitcoin-boot.mjs ORD_LOOPBACK_ORIGIN MANIFEST_ID OUT.gguf [MANIFEST_SHA256]');
    process.exitCode = 2;
  } else {
    try {console.log(JSON.stringify(await reassemble({origin, manifestId, output, expectedManifestSha}))); }
    catch (e) {console.error(e.message); process.exitCode=1;}
  }
}
