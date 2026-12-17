#!/usr/bin/env bash
# Rebuild the registry program from this checkout and compare its SHA-256 with the pinned digest.
# Linux x86_64 only. Downloads the pinned Agave release and verifies its checksum before use.
# Writes only under WORK (default: a new temp dir). Builds; never deploys, signs or sends anything.
#   scripts/reproduce-elf.sh [WORKDIR]      AGAVE_TARBALL=/path/to.tar.bz2 reuses an already-downloaded release
set -euo pipefail
PINNED_ELF=5cdb6396d233e7731dd329f347338961c2a885ee21e510fe422e7c451599e293
AGAVE_SHA=5c9599d7fa397375df69d58e8d4f550ee45463dd6d1ecad9e5a1f053ce8e0933
AGAVE_URL=https://github.com/anza-xyz/agave/releases/download/v4.3.2/solana-release-x86_64-unknown-linux-gnu.tar.bz2
[ "$(uname -s)-$(uname -m)" = "Linux-x86_64" ] || { echo "Linux x86_64 required (got $(uname -s)-$(uname -m))" >&2; exit 2; }
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
[ -f "$ROOT/programs/model-registry/Cargo.lock" ] || { echo "Cargo.lock missing; refusing to build with unpinned dependencies" >&2; exit 2; }
WORK="${1:-$(mktemp -d)}"; mkdir -p "$WORK"
echo "source: $(git -C "$ROOT" rev-parse HEAD)$(git -C "$ROOT" status --porcelain -- programs | grep -q . && echo ' (DIRTY: uncommitted changes under programs/)')"
TAR="${AGAVE_TARBALL:-$WORK/agave.tar.bz2}"
if [ -z "${AGAVE_TARBALL:-}" ]; then curl --proto '=https' --tlsv1.2 --fail --silent --show-error --location --retry 2 "$AGAVE_URL" -o "$TAR"; fi
echo "$AGAVE_SHA  $TAR" | sha256sum -c -
mkdir -p "$WORK/agave" && tar -xjf "$TAR" -C "$WORK/agave"
export PATH="$WORK/agave/solana-release/bin:$PATH"
cargo-build-sbf --version
# Build from a copy so target/ and generated files never touch your checkout.
mkdir -p "$WORK/src" && cp -R "$ROOT/programs/model-registry" "$WORK/src/" && rm -rf "$WORK/src/model-registry/target"
(cd "$WORK/src/model-registry" && cp Cargo.lock "$WORK/Cargo.lock.before" && cargo-build-sbf --tools-version v1.57 --sbf-out-dir "$WORK/out")
cmp "$WORK/Cargo.lock.before" "$WORK/src/model-registry/Cargo.lock" || { echo "build changed Cargo.lock: dependencies are not pinned" >&2; exit 3; }
GOT="$(sha256sum "$WORK/out/bitsolvm_model_registry.so" | cut -d' ' -f1)"
echo "built:  $GOT"; echo "pinned: $PINNED_ELF"
# cargo-build-sbf also drops a throwaway program keypair next to the ELF. It is not a deployment key; never reuse or publish it.
rm -f "$WORK/out/"*-keypair.json
if [ "$GOT" = "$PINNED_ELF" ]; then echo "MATCH (single-builder result; not an independent reproduction)"; else echo "MISMATCH" >&2; exit 1; fi
