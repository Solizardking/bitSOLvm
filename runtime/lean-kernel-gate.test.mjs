import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGate, parseAxiomReport, staticCheckSubject, DEFAULT_TOOLCHAIN } from './lean-kernel-gate.mjs';

const SOURCE = `
namespace BitSOLvm
theorem alpha : 1 = 1 := rfl
theorem beta : 2 = 2 := rfl
end BitSOLvm
#print axioms BitSOLvm.alpha
#print axioms BitSOLvm.beta
`;
const THEOREMS = ['alpha', 'beta'];
const GOOD_REPORT = `'BitSOLvm.alpha' does not depend on any axioms
'BitSOLvm.beta' depends on axioms: [propext, Classical.choice, Quot.sound]
`;

test('static checks pass on a clean subject and fail on sorry / own axioms / gaps', () => {
  assert.equal(staticCheckSubject({ source: SOURCE, theorems: THEOREMS }).ok, true);
  assert.match(staticCheckSubject({ source: SOURCE.replace('rfl', 'sorry'), theorems: THEOREMS }).failures.join(), /sorry/);
  assert.match(staticCheckSubject({ source: SOURCE + '\naxiom cheat : 1 = 2\n', theorems: THEOREMS }).failures.join(), /own axiom/);
  assert.match(staticCheckSubject({ source: SOURCE, theorems: ['alpha', 'gamma'] }).failures.join(), /gamma/);
  const noPrint = SOURCE.replace('#print axioms BitSOLvm.beta', '');
  assert.match(staticCheckSubject({ source: noPrint, theorems: THEOREMS }).failures.join(), /#print axioms/);
  assert.match(staticCheckSubject({ source: SOURCE, theorems: THEOREMS, toolchain: 'other', expectedToolchain: DEFAULT_TOOLCHAIN }).failures.join(), /toolchain/);
});

test('axiom report parser handles both Lean output forms', () => {
  const report = parseAxiomReport(GOOD_REPORT);
  assert.deepEqual(report.get('BitSOLvm.alpha'), []);
  assert.deepEqual(report.get('BitSOLvm.beta'), ['propext', 'Classical.choice', 'Quot.sound']);
});

test('gate is not-run without a runner report — static pass is not verification', () => {
  const r = evaluateGate({ source: SOURCE, theorems: THEOREMS, checkedAt: '2026-12-18T00:00:00Z' });
  assert.equal(r.status, 'not-run');
  assert.match(r.reason, /not kernel verification/);
  assert.equal(r.subject.bytes, Buffer.byteLength(SOURCE));
});

test('gate verifies with a clean report and fails on sorryAx, stray axioms, or missing entries', () => {
  const ok = evaluateGate({ source: SOURCE, theorems: THEOREMS, axiomReport: GOOD_REPORT, checkedAt: '2026-12-18T00:00:00Z' });
  assert.equal(ok.status, 'verified');
  assert.deepEqual(ok.axioms.beta, ['propext', 'Classical.choice', 'Quot.sound']);
  const sorry = evaluateGate({ source: SOURCE, theorems: THEOREMS,
    axiomReport: GOOD_REPORT.replace('[propext, Classical.choice, Quot.sound]', '[sorryAx]') });
  assert.equal(sorry.status, 'failed'); assert.match(sorry.reason, /sorryAx/);
  const stray = evaluateGate({ source: SOURCE, theorems: THEOREMS,
    axiomReport: GOOD_REPORT.replace('Quot.sound', 'cheat') });
  assert.equal(stray.status, 'failed'); assert.match(stray.reason, /cheat/);
  const missing = evaluateGate({ source: SOURCE, theorems: THEOREMS,
    axiomReport: `'BitSOLvm.alpha' does not depend on any axioms\n` });
  assert.equal(missing.status, 'failed'); assert.match(missing.reason, /beta/);
});

test('receipt digest is deterministic over content (checkedAt excluded)', () => {
  const a = evaluateGate({ source: SOURCE, theorems: THEOREMS, axiomReport: GOOD_REPORT, checkedAt: '2026-12-18T00:00:00Z' });
  const b = evaluateGate({ source: SOURCE, theorems: THEOREMS, axiomReport: GOOD_REPORT, checkedAt: '2027-01-01T00:00:00Z' });
  assert.equal(a.receiptSha256, b.receiptSha256);
  const c = evaluateGate({ source: SOURCE + '\n', theorems: THEOREMS, axiomReport: GOOD_REPORT });
  assert.notEqual(a.receiptSha256, c.receiptSha256);
});
