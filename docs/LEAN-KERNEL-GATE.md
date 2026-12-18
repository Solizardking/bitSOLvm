# Isolated Lean kernel verification gate

Status: implemented as a gate and receipt format. The gate itself does
not run Lean and does not create isolation; it verifies the evidence a
runner produces.

```sh
node runtime/lean-kernel-gate.mjs SUBJECT.lean --theorems a,b,c \
  [--toolchain leanprover/lean4:v4.36.0] [--axioms-output runner-output.txt]
```

Exit codes: `0` verified, `1` failed, `2` not-run (no runner report).

## What "verified" means here

A receipt with status `verified` asserts exactly four things about the
exact subject bytes:

1. **Digest** — the SHA-256 of the subject source is recorded in the
   receipt; any byte change produces a different receipt.
2. **Toolchain** — the run used the pinned toolchain
   (`leanprover/lean4:v4.36.0`, the pin shared by both repositories).
3. **Theorem coverage** — every declared theorem exists in the source
   and carries a `#print axioms` statement.
4. **Axiom hygiene** — in the runner's `#print axioms` report, every
   declared theorem depends only on the standard allowlist
   (`propext`, `Classical.choice`, `Quot.sound`). `sorryAx`, a
   subject-declared axiom, or any unexpected axiom fails the gate.

Static checks also reject sources containing `sorry`, `admit`, or their
own `axiom` declarations before any runner output is considered.

## What it does not mean

- Static checks passing without a runner report is **not** verification:
  the receipt status is `not-run` and the exit code is 2.
- The gate does not create the isolation. The runner that produces the
  axiom report must enforce the receipt's isolation spec: no network,
  subject mounted read-only, empty scratch, bounded time (120s) and
  memory (2048 MB), no home/wallet/credential access.
- A verified receipt is not AXIOM/HADES certification, not an
  independent review, and says nothing about any deployed program. It
  binds a Lean source file, a toolchain, and an axiom audit — nothing
  more.

## Receipt

The receipt is JSON: subject digest and size, toolchain pins, theorem
list, per-theorem axioms, static-check results, the isolation spec,
status and reason, and `receiptSha256` — a digest over the receipt's
canonical content (excluding the timestamp), so receipts for the same
subject and outcome are identical regardless of when they were issued.

## CI

In the public repository, `.github/workflows/lean-kernel.yml` runs the
real kernel check for `formal/ModelRegistry.lean`: it installs the
pinned toolchain, runs Lean to produce the axiom report, and evaluates
this gate on it. CI is a convenience runner, not a hardened sandbox;
the installer and actions are upstream references, and reproducible
certification would additionally require immutable toolchain
distribution and action digests (the same caveat the Core kernel
fixtures record).

## Parity

This module and its tests are kept byte-identical in the public
BitSOLvm repository and the private BitSOLvm-Core repository, the same
convention as `bitmap.mjs`, `bitmap-index.mjs`,
`recursive-manifest.mjs`, and `local-terminal.mjs`. Change both copies
together or neither.
