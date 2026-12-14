# BitSOLvm execution evidence interface v0 — proposal

This public interface defines an evidence boundary, not an execution engine or a certificate. It is a research draft; no private implementation is required to inspect or implement the contract.

## Receipt fields

| Field | Meaning |
| --- | --- |
| protocol | bitsolvm/execution-receipt/v0 |
| subject_sha256 | SHA-256 of the exact reviewed subject manifest bytes |
| recipe_sha256 | SHA-256 of the exact recipe bytes |
| model_sha256 | SHA-256 of the exact model bytes, or null if not established |
| runtime_sha256 | SHA-256 of the reviewed runtime artifact, or null |
| transport | pass, fail, unknown, or not_run |
| inference | pass, fail, unknown, or not_run |
| lean_kernel | pass, fail, unknown, or not_run |
| theorem_sha256 | SHA-256 of exact theorem source bytes, or null |
| proof_sha256 | SHA-256 of exact proof source bytes, or null |
| lean_toolchain | Pinned toolchain identity, or null |
| lean_dependencies_sha256 | SHA-256 of exact dependency manifest bytes, or null |
| evidence_sha256 | SHA-256 of a separately reviewed evidence package, or null |

Hashes are lowercase 64-character hexadecimal strings. Required keys must be present; null means unestablished, never a wildcard. This proposal does not define canonical JSON: retain the exact UTF-8 receipt bytes and compute the SHA-256 of those bytes separately. Do not put a receipt's own digest inside itself. Subject and evidence manifest formats require separate versioned specifications.

## Verification semantics

A pass is an assertion about the stated stage, not an independently verified result. A transport pass concerns byte reconstruction; inference pass concerns an observed bounded execution; a Lean kernel pass requires an exact theorem and proof, pinned toolchain/dependencies, genuine kernel acceptance, and reviewed axiom policy. Missing evidence or unavailable pins must not be presented as verified. An inference pass requires model and runtime pins. A Lean kernel pass requires theorem, proof, toolchain, dependency and evidence pins. Validators must not promote receipt assertions to certification without independent evidence.

AXIOM admission and HADES independent reproduction, if established later, must be distinct authenticated records bound to the receipt digest and subject. A future Solana commitment can identify published receipt bytes but is not itself evidence of mathematical correctness.

## Publication boundary

Do not include raw prompts, proprietary code, model weights, secrets, private logs or identifying user data in a public receipt. Export only reviewed public metadata. No wallet operation, transaction, signing, chain publication or live integration is authorized by this interface.

Status: proposed specification only; no runtime or certified proof result is introduced here.
