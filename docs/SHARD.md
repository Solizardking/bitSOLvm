# BitSOLvm SHARD v0.1 — research specification

Bitcoin anchors model identity; Solana coordinates independent tasks; off-chain workers perform computation. Lean kernel replay checks proof correctness. No deployed program, payment, token, or certification is implied.

## Identity and commitments

Use the existing verified Bitcoin recipe bytes and SHA-256 as the model identity. A Merkle root is optional and must remain unanchored until independently checked against a confirmed Bitcoin inscription. Model identity does not establish model execution provenance. All protocol hashes use SHA-256 with domain separation and versioned, unambiguous length-prefixed encoding; the exact binary codec is a prerequisite to interoperability.

## Proposed Solana accounts

| Account | Seeds (conceptual) | Authority / contents |
|---|---|---|
| Model | model, recipe digest | immutable recipe pin; optional separately verified root |
| Worker | worker, public key | worker authority, capabilities |
| Job | job, requester, nonce | theorem/environment digests, verifier policy, deadline |
| Task | task, job, index | strategy commitment, worker, lease epoch, expiry |
| Result | result, task, epoch | candidate proof digest, worker identity |
| Verification | verification, result, verifier | subject-bound independent verdict |
| Final | final, job | immutable accepted result |

All keys and integer encodings must be fixed before implementation. Validate ownership, discriminators, signer authority, PDA derivation and account relationships. No global writable queue. Independent task claims write separate task accounts; finalization serializes on the job account.

## State machine

Requester creates a job with bounded task count and immutable theorem, environment and verifier policy. Each task begins open. An eligible worker claims it with a bounded lease. Only that worker may commit a result during the current lease. Expiry permits reassignment with a strictly increasing epoch; old results cannot satisfy a new epoch. An authorized independent verifier binds its verdict to job, task, epoch, theorem, environment and candidate digest. Finalization accepts only a positive current receipt before the job deadline, at most once. Expired jobs cannot finalize. No payments in v0.1.

Use Solana slot deadlines in a future program; local simulator uses explicit logical ticks. No wall-clock assumptions or trusted worker-supplied timestamps.

## Proof search first

Workers independently explore tactic families or seeds against the same pinned theorem. A separate verifier checks exact theorem identity, pinned imports/toolchain, permitted axioms, and kernel acceptance. Reject sorry, unauthorized axioms, theorem substitution and stale receipts. Run untrusted proof candidates in isolated resource-limited environments. No shell or network access for candidates. A verifier signature is an attestation, not an on-chain kernel replay.

## Future model parallelism

Partition by actual tensor/layer layout, not equal byte slices. Authenticate model bytes against a trusted commitment. Activations and KV caches stay off-chain. Benchmark two local workers against single-node inference before WAN scheduling. Define numerical tolerances, failure recovery and privacy policy before accepting remote execution. No claim of faster inference or verified model execution.

## Acceptance gates

1. Deterministic local simulator with independent task claims, lease expiry, stale receipt rejection and exactly-once finalization.
2. Genuine Lean kernel replay on fixed theorem fixtures, including negative cases.
3. Canonical codec and signed receipt fixtures; threat model and formal state transition invariants.
4. Lean SVM implementation and LiteSVM tests, independent AXIOM/HADES review.
5. Explicit approval before devnet deployment, any signing, paid compute, escrow or mainnet activity.

## Invariants to prove

- Only authorized workers commit results for current leases.
- Verification binds to the exact immutable job and current result.
- No expired or rejected result finalizes.
- Each job finalizes at most once.
- Independent task transitions do not mutate unrelated tasks.

These are proposed obligations, not proven theorems. No settlement or economic guarantees are in scope.
