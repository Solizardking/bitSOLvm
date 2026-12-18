// BitSOLvm local terminal: a fully offline, file-sandboxed command shell
// for inspecting boot manifests on the operator's own machine.
//
// Boundaries (fail closed, by construction):
// - No network at all. There is no fetch, no socket, and no remote source
//   in this module; remote lookups (e.g. the TRAC Bitmap readback) stay
//   with their own explicit commands elsewhere.
// - No signing, no wallet, no broadcasting, no file writes. Commands only
//   read, hash, validate, and resolve.
// - File access is sandboxed to one manifest directory chosen at startup.
//   Manifests are read as `<dir>/<inscription-id>.json`; ids must match
//   the inscription-id shape before any path is built, and `hash` /
//   `validate` take a bare file name inside the same directory.
// - Size caps reuse the recursive-manifest bounds (64,000 bytes per
//   manifest; 32,000,000 bytes for a hashed file).
//
// The command interpreter is pure and injectable (readFile is a
// dependency), so tests run entirely in memory. The CLI at the bottom
// wires it to node:readline and the local filesystem.
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { readFile as fsReadFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveRecursiveManifest, validateManifestNode, RECURSIVE_LIMITS } from './recursive-manifest.mjs';

const validId = v => typeof v === 'string' && /^[a-f0-9]{64}i(?:0|[1-9][0-9]{0,9})$/.test(v);
const validName = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(v) && !v.includes('..');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

const HELP = [
  'commands:',
  '  help                       show this list',
  '  limits                     show the bounded-traversal limits',
  '  bitmap <reference>         syntax-check a Bitmap reference (syntax only; no claim, ownership, or existence check)',
  '  hash <file>                sha256 of a file in the manifest directory (max 32,000,000 bytes)',
  '  validate <file>            validate one manifest file (v1 leaf or v2 node)',
  '  resolve <manifest-id> [sha256]  flatten a recursive manifest from <id>.json files in the manifest directory',
  '  quit                       exit',
].join('\n');

// Syntax-only Bitmap reference parse. Mirrors the documented grammar in
// docs/BITMAP.md; it establishes nothing about existence, first claim,
// parentage, or ownership.
export function parseBitmapSyntax(reference) {
  if (typeof reference !== 'string' || reference !== reference.trim() || /\s/.test(reference))
    throw Error('Invalid Bitmap reference');
  const district = /^([0-9]{1,10})\.bitmap$/.exec(reference);
  if (district) return { kind: 'district', blockHeight: Number(district[1]), reference };
  const parcel = /^([0-9]{1,10})\.([0-9]{1,10})\.bitmap$/.exec(reference);
  if (parcel) return { kind: 'parcel', transactionIndex: Number(parcel[1]), blockHeight: Number(parcel[2]), reference };
  throw Error('Invalid Bitmap reference');
}

export function createLocalTerminal({ readFile, manifestDir = '.' } = {}) {
  if (typeof readFile !== 'function') throw Error('createLocalTerminal requires a readFile(name) function');
  const readNamed = async name => {
    if (!validName(name)) throw Error('Invalid file name (bare names inside the manifest directory only)');
    return Buffer.from(await readFile(name));
  };
  const readManifestById = async id => {
    if (!validId(id)) throw Error('Invalid manifest id');
    const raw = await readNamed(id + '.json');
    if (raw.length > RECURSIVE_LIMITS.maxManifestBytes) throw Error('Manifest exceeds byte cap: ' + id);
    return raw;
  };

  async function execute(line) {
    const text = String(line ?? '').trim();
    if (!text) return { output: '', exitCode: 0, quit: false };
    const [cmd, ...args] = text.split(/\s+/);
    try {
      switch (cmd) {
        case 'help': return { output: HELP, exitCode: 0, quit: false };
        case 'quit': case 'exit': return { output: 'bye', exitCode: 0, quit: true };
        case 'limits': return { output: JSON.stringify(RECURSIVE_LIMITS, null, 2), exitCode: 0, quit: false };
        case 'bitmap': {
          if (args.length !== 1) throw Error('Usage: bitmap <reference>');
          const parsed = parseBitmapSyntax(args[0]);
          return { output: JSON.stringify({ ...parsed, syntaxOnly: true, claimChecked: false, ownershipChecked: false }), exitCode: 0, quit: false };
        }
        case 'hash': {
          if (args.length !== 1) throw Error('Usage: hash <file>');
          const raw = await readNamed(args[0]);
          if (raw.length > RECURSIVE_LIMITS.maxBytes) throw Error('File exceeds byte cap');
          return { output: JSON.stringify({ file: args[0], bytes: raw.length, sha256: sha256(raw) }), exitCode: 0, quit: false };
        }
        case 'validate': {
          if (args.length !== 1) throw Error('Usage: validate <file>');
          const raw = await readNamed(args[0]);
          if (raw.length > RECURSIVE_LIMITS.maxManifestBytes) throw Error('Manifest exceeds byte cap');
          let parsed; try { parsed = JSON.parse(raw.toString('utf8')); } catch { throw Error('Manifest is not valid JSON'); }
          const node = validateManifestNode(parsed, { isRoot: parsed?.format === 'lean-ordinal-boot/v2' });
          const summary = node.kind === 'leaf'
            ? { file: args[0], format: parsed.format, kind: 'leaf', chunks: node.chunks.length, modelBytes: node.model.bytes }
            : { file: args[0], format: parsed.format, kind: 'node', parts: node.parts.length, hasModel: node.model !== null };
          return { output: JSON.stringify(summary), exitCode: 0, quit: false };
        }
        case 'resolve': {
          if (args.length < 1 || args.length > 2) throw Error('Usage: resolve <manifest-id> [sha256]');
          const plan = await resolveRecursiveManifest({ rootId: args[0], expectedRootSha: args[1], readManifest: readManifestById });
          return { output: JSON.stringify({ rootId: plan.rootId, rootSha: plan.rootSha, stats: plan.stats, chunks: plan.chunks }), exitCode: 0, quit: false };
        }
        default: return { output: 'unknown command: ' + cmd + '\n' + HELP, exitCode: 2, quit: false };
      }
    } catch (e) {
      return { output: 'error: ' + e.message, exitCode: 1, quit: false };
    }
  }
  return { execute, manifestDir };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const dir = resolve(process.argv[2] ?? '.');
  const terminal = createLocalTerminal({ manifestDir: dir,
    readFile: name => fsReadFile(join(dir, name)) });
  console.log('bitsolvm local terminal — offline, read-only, sandboxed to ' + dir + '\ntype "help"');
  if (!process.stdin.isTTY) {
    // Piped mode: one command per line, no prompt, exit code reflects errors.
    let failed = false;
    for await (const line of createInterface({ input: process.stdin })) {
      const r = await terminal.execute(line);
      if (r.output) console.log(r.output);
      if (r.exitCode !== 0) failed = true;
      if (r.quit) break;
    }
    process.exitCode = failed ? 1 : 0;
  } else {
    const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: 'bitsolvm> ' });
    rl.prompt();
    rl.on('line', async line => {
      const r = await terminal.execute(line);
      if (r.output) console.log(r.output);
      if (r.quit) { rl.close(); return; }
      rl.prompt();
    });
  }
}
