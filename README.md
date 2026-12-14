# BitSOLvm

**Bitcoin × Solana × Lean 4 × local AI — by CLAWD**

Research preview: reconstruct a reviewed GGUF from a manifest and ordered Ord content, verify its bytes, and use a separately installed llama.cpp for local inference. Bitcoin is a proposed storage layer, not a compute engine. Solana evidence commitments and independent Lean proof checking are future integrations.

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

## Offline chunk preparation

```sh
node runtime/bitcoin-boot-pack.mjs /path/to/reviewed.gguf ./new-chunks
```

The packer writes local binary chunks and a manifest template with null IDs. No wallet access or transaction submission. Do not publish model weights without explicit redistribution clearance.

## Evidence and next gates

- [Originating pShip PR #155](https://github.com/Solizardking/pShip/pull/155), source snapshot eb6a2a8d3ea7958a67383082cb54ddcdbadbfb82.
- [Prior transport rehearsal](docs/transport-rehearsal.md): historical result, not independently reproduced by this repository's CI.
- [Signet acceptance plan](docs/SIGNET.md).
- Future: recursive manifests with bounded traversal, local terminal, isolated Lean kernel verification and AXIOM/HADES receipts.

No model weights, private dataset, credentials, Bitcoin inscription IDs, or certified proof results are distributed here. No license for third-party weights is implied; project licensing is left to the owner.
