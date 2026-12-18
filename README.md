# BitSOLvm

**Bitcoin × Solana × Lean 4 × local AI — by CLAWD**

Research preview: reconstruct a reviewed GGUF from a manifest and ordered Ord content, verify its bytes, and use a separately installed llama.cpp for local inference. A 408-byte recipe is anchored by a Bitcoin reveal; the 7B GGUF stays off-chain. Bitcoin is not a compute engine. Solana evidence commitments and independent Lean proof checking are future integrations.

## Quickstart (Node.js 22+, no npm dependencies)

```sh
npm test
npm run demo
```

The demo constructs synthetic GGUF-shaped bytes, serves them on loopback, and checks exact reconstruction from an empty output directory. It does **not** run inference, access Bitcoin, or prove anything about Lean.

For a real locally acquired, reviewed GGUF (max 32 MB), use two terminals:

```sh
node runtime/bitcoin-boot-fixture.mjs /path/to/reviewed.gguf
# In another terminal, substitute the printed origin, manifestId and manifestSha:
node runtime/bitcoin-boot.mjs ORIGIN MANIFEST_ID ./reassembled.gguf MANIFEST_SHA256
# Use your own independently reviewed llama.cpp build:
llama-cli -m ./reassembled.gguf -p "Once upon a time" -n 24
```

Use an isolated, low-privilege environment for untrusted model files. No downloads, fallback inference, or execution of inscription-supplied scripts are built into the loader. A digest proves byte integrity relative to a trusted pin, not model safety or authorship.

## Inspect the Bitcoin mainnet recipe

Open the [BitSOLvm recipe inspector](https://bitsolvm.onrender.com/#mainnet-recipe). The Render static API at [`/api/v1/mainnet-recipe.json`](https://bitsolvm.onrender.com/api/v1/mainnet-recipe.json) serves the exact 408 recipe bytes. The inspector hashes this copy and, when you click **Check live Bitcoin reveal**, fetches only the pinned transaction from mempool.space, verifies its Ord witness body, and shows the source's current confirmation status. An unavailable source is reported as unknown. This is a read-only third-party readback, not an independent Bitcoin full-node or Ordinals index verification.

```sh
node runtime/check-mainnet-recipe.mjs         # Offline: hash and decode the pinned bytes
node runtime/check-mainnet-recipe.mjs --live  # Also verify the exact public reveal and report current status
```

No wallet, new Render service, model download, inference, or Lean proof execution is part of this path. The recipe points to the pinned Hugging Face revision of the model, its whole-file checksum, and an exact llama.cpp commit. The browser's synthetic cold boot remains a separate transport test.

## Offline chunk preparation

```sh
node runtime/bitcoin-boot-pack.mjs /path/to/reviewed.gguf ./new-chunks
```

The packer writes local binary chunks and a manifest template with null IDs. No wallet access or transaction submission. Do not publish model weights without explicit redistribution clearance.

## Evidence and next gates

- [Originating pShip PR #155](https://github.com/Solizardking/pShip/pull/155), source snapshot eb6a2a8d3ea7958a67383082cb54ddcdbadbfb82.
- [Prior transport rehearsal](docs/transport-rehearsal.md): historical result, not independently reproduced by this repository's CI.
- [Signet acceptance plan](docs/SIGNET.md).
- Recursive manifests with bounded traversal: implemented, see [docs](docs/RECURSIVE-MANIFESTS.md).
- Local terminal (offline, read-only, sandboxed): implemented, see [docs](docs/LOCAL-TERMINAL.md).
- Isolated Lean kernel verification gate: implemented, see [docs](docs/LEAN-KERNEL-GATE.md). A gate receipt is not AXIOM/HADES certification.
- Future: AXIOM/HADES receipts.

No model weights, private dataset, credentials, or certified proof results are distributed here. No license for third-party weights is implied.

## Research licensing and publication policy

[Proposed CLAWD Sovereign research license](LICENSE) — owner-review draft, not effective until expressly adopted by the applicable rights holder. BitSOLvm is public source-available research, not an OSI-approved open-source release under these proposed terms. Prior valid grants and GitHub platform permissions remain unaffected.

See [IP and private Core boundary](IP.md), [third-party notices](NOTICE.md), [branding](TRADEMARKS.md), [security policy](SECURITY.md), and [contributing](CONTRIBUTING.md). The private Core repository is planned, not established. No production or commercial rights are implied.

Bitmap references: see [read-only inspector and boundaries](docs/BITMAP.md).
