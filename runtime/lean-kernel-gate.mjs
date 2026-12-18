// Isolated Lean kernel verification gate.
//
// The gate binds four things together and refuses to say "verified"
// unless all four check out:
//   1. Subject bytes: the exact SHA-256 of the Lean source under review.
//   2. Toolchain pin: the expected Lean toolchain string (default
//      leanprover/lean4:v4.36.0, the pin used across both repositories).
//   3. Theorem coverage: every declared theorem exists in the source
//      and has a `#print axioms` statement, so its axiom use is audited.
//   4. Axiom hygiene: a runner-produced `#print axioms` report in which
//      every declared theorem depends only on the standard axiom
//      allowlist (propext, Classical.choice, Quot.sound) — never on
//      sorryAx and never on a subject-declared or unexpected axiom.
//
// Static hygiene is also enforced on the source itself: no `sorry`, no
// `admit`, and no `axiom` declarations (a subject may not smuggle in its
// own axioms).
//
// The gate does NOT create isolation and does NOT run Lean itself. The
// axiom report must come from a runner that enforces ISOLATION_SPEC
// (no network, read-only subject, bounded time/memory). Without a
// runner report the receipt status is "not-run" and the exit code is 2:
// static checks passing is not kernel verification. A "verified"
// receipt asserts only digest + toolchain + theorem coverage + axiom
// hygiene for the exact subject bytes — it is not AXIOM/HADES
// certification and says nothing about any deployed program.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_TOOLCHAIN = 'leanprover/lean4:v4.36.0';
export const AXIOM_ALLOWLIST = Object.freeze(['propext', 'Classical.choice', 'Quot.sound']);
export const ISOLATION_SPEC = Object.freeze({
  network: 'none',
  filesystem: 'subject mounted read-only; empty scratch directory; no home, wallet, or credential access',
  timeoutSeconds: 120,
  memoryMb: 2048,
  note: 'The gate does not create this isolation; the runner that produced the axiom report must enforce it.',
});

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const validHash = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object')
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}

export function staticCheckSubject({ source, theorems, toolchain = DEFAULT_TOOLCHAIN, expectedToolchain = DEFAULT_TOOLCHAIN }) {
  const text = Buffer.from(source).toString('utf8');
  const failures = [];
  if (toolchain !== expectedToolchain) failures.push(`toolchain mismatch: got ${toolchain}, expected ${expectedToolchain}`);
  if (/\bsorry\b/.test(text)) failures.push('source contains sorry');
  if (/\badmit\b/.test(text)) failures.push('source contains admit');
  for (const m of text.matchAll(/^[ \t]*axiom[ \t]+([A-Za-z0-9_.']+)/gm))
    failures.push('source declares its own axiom: ' + m[1]);
  if (!Array.isArray(theorems) || theorems.length < 1) failures.push('no theorems declared');
  for (const name of theorems ?? []) {
    const short = String(name).split('.').pop();
    if (!new RegExp(`\\btheorem[ \\t]+(?:[A-Za-z0-9_.']*\\.)?${escapeRe(short)}\\b`).test(text))
      failures.push('theorem not found in source: ' + name);
    if (!new RegExp(`#print[ \\t]+axioms[ \\t]+\\S*${escapeRe(short)}\\b`).test(text))
      failures.push('no #print axioms statement for: ' + name);
  }
  return { ok: failures.length === 0, failures };
}

// Parses Lean `#print axioms` output:
//   'Ns.thm' depends on axioms: [propext, Classical.choice, Quot.sound]
//   'Ns.thm' does not depend on any axioms
// Returns a Map from the printed (possibly qualified) name to its axioms.
export function parseAxiomReport(text) {
  const out = new Map();
  for (const m of String(text).matchAll(/'([^']+)' depends on axioms: \[([^\]]*)\]/g))
    out.set(m[1], m[2].split(',').map(s => s.trim()).filter(Boolean));
  for (const m of String(text).matchAll(/'([^']+)' does not depend on any axioms/g))
    out.set(m[1], []);
  return out;
}

export function evaluateGate({ source, theorems, toolchain = DEFAULT_TOOLCHAIN,
                               expectedToolchain = DEFAULT_TOOLCHAIN, axiomReport = null, checkedAt }) {
  const bytes = Buffer.from(source);
  const subject = { sha256: sha256(bytes), bytes: bytes.length };
  const statik = staticCheckSubject({ source: bytes, theorems, toolchain, expectedToolchain });
  const receipt = {
    kind: 'bitsolvm-lean-kernel-gate/v1',
    subject, toolchain, expectedToolchain,
    theorems: [...(theorems ?? [])],
    staticChecks: { ok: statik.ok, failures: statik.failures },
    axioms: {},
    isolation: ISOLATION_SPEC,
    status: 'not-run',
    reason: 'no runner axiom report supplied; static checks are not kernel verification',
    checkedAt: checkedAt ?? new Date().toISOString(),
  };
  if (!statik.ok) {
    receipt.status = 'failed';
    receipt.reason = 'static checks failed';
  } else if (axiomReport !== null && axiomReport !== undefined) {
    const report = parseAxiomReport(axiomReport);
    const failures = [];
    for (const name of receipt.theorems) {
      const short = String(name).split('.').pop();
      const entry = [...report.entries()].find(([k]) => k === name || k.split('.').pop() === short);
      if (!entry) { failures.push('axiom report has no entry for: ' + name); continue; }
      receipt.axioms[name] = entry[1];
      for (const ax of entry[1])
        if (!AXIOM_ALLOWLIST.includes(ax)) failures.push(`theorem ${name} depends on non-allowlisted axiom: ${ax}`);
    }
    if (failures.length) { receipt.status = 'failed'; receipt.reason = failures.join('; '); }
    else { receipt.status = 'verified'; receipt.reason = 'digest, toolchain, theorem coverage, and axiom hygiene verified for the exact subject bytes'; }
  }
  const { checkedAt: _omit, ...digestInput } = receipt;
  receipt.receiptSha256 = sha256(Buffer.from(canonical(digestInput)));
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const file = args.find(a => !a.startsWith('--'));
  const opt = name => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : undefined; };
  if (!file || !opt('theorems')) {
    console.error('Usage: node lean-kernel-gate.mjs SUBJECT.lean --theorems a,b,c [--toolchain PIN] [--axioms-output FILE]');
    process.exitCode = 2;
  } else {
    try {
      const source = await readFile(resolve(file));
      const axiomReport = opt('axioms-output') ? await readFile(resolve(opt('axioms-output')), 'utf8') : null;
      const receipt = evaluateGate({ source, theorems: opt('theorems').split(',').map(s => s.trim()).filter(Boolean),
        toolchain: opt('toolchain') ?? DEFAULT_TOOLCHAIN, axiomReport });
      console.log(JSON.stringify(receipt, null, 2));
      process.exitCode = receipt.status === 'verified' ? 0 : receipt.status === 'failed' ? 1 : 2;
    } catch (e) { console.error(e.message); process.exitCode = 1; }
  }
}
