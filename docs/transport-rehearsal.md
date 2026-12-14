# LEAN Bitcoin boot medium (rehearsal)

Start from one manifest inscription ID, not a Hugging Face URL. The loader only reads /content/<id> on a literal loopback ord origin, never follows redirects, validates the ordered list and exact byte counts, hashes every chunk, checks the GGUF magic and the final SHA-256, and atomically publishes a new local file only after all checks pass. The optional manifest hash supplies an independent input pin. An ord node is a trust boundary: verify Bitcoin network, inscription identity and confirmations with your own node, rather than trusting an arbitrary HTTP host. A hash is not a model safety or provenance certification.

## Repeat the cold-cache rehearsal

1. Obtain a reviewed local GGUF and record its SHA-256. The transport fixture used here is ggml-org/tiny-llamas stories260K.gguf at commit 99dd1a73db5a37100bd4ae633f4cfce6560e1567, a story model, not a Lean prover. No weights are redistributed by this PR; do not publish weights without a reviewed license.
2. In one terminal: node bitcoin-boot-fixture.mjs /path/to/model.gguf
3. In another: node bitcoin-boot.mjs ORD_LOOPBACK_ORIGIN MANIFEST_ID ./reassembled.gguf MANIFEST_SHA256
4. Use an independently reviewed local llama.cpp build with the reassembled file. Do not run binaries or scripts referenced by an inscription. No hosted model fallback. Any model-generated Lean source remains untrusted; check it in an isolated, no-network Lean environment with the exact toolchain and audit its axioms before claiming proof. Never trust a GPU or llama.cpp completion as a proof result.

Synthetic transport evidence: 1,185,376 real GGUF bytes reassembled from four distinct chunks, matching every source byte and the published SHA-256 047bf46455a544931cff6fef14d7910154c56afbc23ab1c5e56a72e69912c04b. This uses a local Ord-shaped HTTP fixture, not Bitcoin or real inscription IDs. The four loader tests cover cold-cache success, whole-file and chunk tampering, missing and oversize content, bad manifest pin, reorder, and no redirects or upstream fallback. The first four Studio tests are retained.

## Signet next

Select a tiny artifact with explicit redistribution clearance, inscribe chunks with an owner-held Signet wallet, wait for confirmation, and construct a new manifest from the actual IDs. Reassemble from your synced ord node in a fresh directory. After that, test offline llama.cpp output from those exact bytes and a separately isolated Lean kernel check. The sample story model is only for transport/inference; use a separate Lean-capable model for generated proof candidates. No BTC, funding, signing, mainnet inscriptions, or output marked certified in this PR.

## Rehearsal results

The pinned llama.cpp source archive at 0f8f3d7b93ffb4db5b0ab5b159fe94b13d6593c9 was built locally with LLAMA_CURL=OFF. Its upstream simple CPU example loaded the reconstructed GGUF from a local file and completed a bounded story prompt (24 generated tokens requested); no hosted model was used. Separately, Lean 4.36.0 checked a handwritten arithmetic fixture with no axioms. This did not produce or check a model-generated theorem.

The offline packer, bitcoin-boot-pack.mjs, emits ordered binary chunks and a manifest template with null inscription IDs. It never fabricates chain IDs or submits a transaction. The tested model packed into four pieces and reconstructs the pinned SHA-256. Do not select a model for public inscription until its specific weights have verified redistribution terms.
