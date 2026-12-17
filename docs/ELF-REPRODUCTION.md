# Registry ELF reproduction receipt (first reproduction, not independent)

Scope: Solana.md section 2, "reproduce the release". One builder, run by the same party that wrote the client tooling. The runbook
requires an **independent** reviewer; this receipt does not replace that. It shows the pinned digest is reproducible, nothing more.

| Field | Value |
| --- | --- |
| Source commit | `c49041c2b2afa5407f757ffff86f5ab65a5e75e4` (detached checkout, clean worktree) |
| Distribution | Agave v4.3.2 `solana-release-x86_64-unknown-linux-gnu.tar.bz2`, SHA-256 `5c9599d7fa397375df69d58e8d4f550ee45463dd6d1ecad9e5a1f053ce8e0933` (matched the CI pin before extraction) |
| Tools | `cargo-build-sbf 4.4.0`, platform-tools v1.57, host Linux x86_64 |
| Command | `cargo-build-sbf --tools-version v1.57 --sbf-out-dir <out>` in `programs/model-registry` |
| Result | `bitsolvm_model_registry.so`, 7,304 bytes |
| ELF SHA-256 | `5cdb6396d233e7731dd329f347338961c2a885ee21e510fe422e7c451599e293` |
| Pinned digest | `5cdb6396d233e7731dd329f347338961c2a885ee21e510fe422e7c451599e293` — **match** |
| Second build | Different checkout path and fresh target dir: same digest, so no path dependence seen |

## Finding: dependencies are not locked in the repository
`programs/model-registry` has no committed `Cargo.lock`, and CI builds without `--locked`. Cargo resolved 25 packages fresh on each build. Both
builds got the same set (lockfile SHA-256 `014d239125a6bb0ca0a3eae7ee3958779bd110b49a6fd99e29bc2922246bff89`), but a later build could
resolve different transitive versions and change the digest. Recommended before any deployment: commit that lockfile, build with `--locked`,
and make CI compare the result to the pinned digest rather than only printing it (the current workflow records the digest it builds).

## Not done
LiteSVM replay with this exact ELF (CI already reports it; not re-run here), Lean 4.36.0 replay of `formal/ModelRegistry.lean`, reading the
program source for account-check review, and an independent builder. `cargo-build-sbf` also writes a throwaway program keypair next to the
ELF; that file is a build side effect, is not a deployment key, and must never be reused or published.

## Update: lockfile committed, CI compares to the pinned digest
`programs/model-registry/Cargo.lock` (SHA-256 `014d239125a6bb0ca0a3eae7ee3958779bd110b49a6fd99e29bc2922246bff89`) is now committed; a fresh resolution on a later day gave the same file and the
same ELF digest. CI now fails if the lockfile is missing or changed by the build, and fails if the built ELF differs from the pinned `5cdb6396...`.
Note: `cargo-build-sbf ... -- --locked` did **not** fail when the lockfile was removed (the build regenerated it), so it is not relied on. This is still a single-builder result,
not the independent reproduction the runbook requires.

## Run it yourself
`scripts/reproduce-elf.sh [WORKDIR]` (Linux x86_64) downloads the pinned Agave release, checks its SHA-256, builds the program from a copy of your checkout, refuses to run without
`Cargo.lock`, fails if the build changes the lockfile, and compares the ELF to the pinned digest (`MATCH` or `MISMATCH`). It deploys, signs and sends nothing, and deletes the throwaway
program keypair that `cargo-build-sbf` writes. Set `AGAVE_TARBALL=/path/to/release.tar.bz2` to reuse a download. A source change of one byte produces `MISMATCH`.
A match from your own machine is the independent reproduction the runbook asks for only if you are not the party that wrote the tooling.
