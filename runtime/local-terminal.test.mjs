import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createLocalTerminal, parseBitmapSyntax } from './local-terminal.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
const id = n => String(n).padStart(64, '0') + 'i0';
const hash = n => String(n).padStart(64, 'a').slice(0, 64);
const chunk = (n, bytes = 8) => ({ id: id(n), sha256: hash(n), bytes });

function terminalWith(files) {
  const map = new Map(Object.entries(files));
  return createLocalTerminal({ manifestDir: 'mem', readFile: async name => {
    const raw = map.get(name); if (raw === undefined) throw Error('ENOENT: ' + name);
    return Buffer.from(raw);
  } });
}

test('help, limits, quit and unknown commands behave', async () => {
  const t = terminalWith({});
  assert.match((await t.execute('help')).output, /resolve <manifest-id>/);
  const limits = JSON.parse((await t.execute('limits')).output);
  assert.equal(limits.maxDepth, 4); assert.equal(limits.maxManifests, 16);
  assert.equal((await t.execute('quit')).quit, true);
  const unknown = await t.execute('frobnicate');
  assert.equal(unknown.exitCode, 2); assert.match(unknown.output, /unknown command/);
  assert.equal((await t.execute('   ')).exitCode, 0);
});

test('bitmap command is syntax-only and labels its boundaries', async () => {
  const t = terminalWith({});
  const d = JSON.parse((await t.execute('bitmap 840000.bitmap')).output);
  assert.deepEqual(d, { kind: 'district', blockHeight: 840000, reference: '840000.bitmap',
    syntaxOnly: true, claimChecked: false, ownershipChecked: false });
  const p = JSON.parse((await t.execute('bitmap 3.840000.bitmap')).output);
  assert.equal(p.kind, 'parcel'); assert.equal(p.transactionIndex, 3);
  assert.equal((await t.execute('bitmap not-a-bitmap')).exitCode, 1);
  assert.throws(() => parseBitmapSyntax('840000.bitmap '), /Invalid Bitmap reference/);
});

test('hash and validate work inside the sandbox; traversal names are refused', async () => {
  const leaf = JSON.stringify({ format: 'lean-ordinal-boot/v1',
    model: { format: 'gguf', sha256: hash(9), bytes: 8 },
    chunks: [{ ...chunk(1), index: 0 }] });
  const t = terminalWith({ 'leaf.json': leaf, 'note.txt': 'hello' });
  const h = JSON.parse((await t.execute('hash note.txt')).output);
  assert.equal(h.bytes, 5); assert.equal(h.sha256, sha('hello'));
  const v = JSON.parse((await t.execute('validate leaf.json')).output);
  assert.deepEqual(v, { file: 'leaf.json', format: 'lean-ordinal-boot/v1', kind: 'leaf', chunks: 1, modelBytes: 8 });
  for (const bad of ['hash ../secret', 'hash /etc/passwd', 'validate a/b.json', 'hash ..']) {
    assert.equal((await t.execute(bad)).exitCode, 1, bad);
  }
  assert.equal((await t.execute('validate missing.json')).exitCode, 1);
});

test('resolve flattens a recursive manifest stored as <id>.json files', async () => {
  const leafRaw = JSON.stringify({ format: 'lean-ordinal-boot/v1',
    model: { format: 'gguf', sha256: hash(9), bytes: 8 },
    chunks: [{ ...chunk(1), index: 0 }] });
  const rootRaw = JSON.stringify({ format: 'lean-ordinal-boot/v2',
    model: { format: 'gguf', sha256: hash(9), bytes: 8 },
    parts: [{ kind: 'manifest', id: id(21), sha256: sha(leafRaw) }] });
  const t = terminalWith({ [id(21) + '.json']: leafRaw, [id(22) + '.json']: rootRaw });
  const out = JSON.parse((await t.execute(`resolve ${id(22)} ${sha(rootRaw)}`)).output);
  assert.equal(out.stats.manifests, 2); assert.equal(out.stats.chunks, 1); assert.equal(out.stats.bytes, 8);
  // A wrong root pin fails closed through the terminal too.
  const bad = await t.execute(`resolve ${id(22)} ${hash(3)}`);
  assert.equal(bad.exitCode, 1); assert.match(bad.output, /digest mismatch/);
  // A malformed id never reaches the file layer.
  assert.equal((await t.execute('resolve ../../etc/passwd')).exitCode, 1);
});
