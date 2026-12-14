# Signet acceptance gates

Status: planned, not performed.

1. Establish explicit redistribution permission for the exact model weights and record source revision, license, size and SHA-256. No private proof dataset or third-party credentials.
2. Run the offline chunk packer and independently verify every chunk against its manifest template.
3. In an owner-controlled Signet environment, separately approve publication and fee budget. No signing or funding is implemented here.
4. Record actual confirmed inscription IDs and network identity from a trusted local Bitcoin/ord node. Replace null IDs only with observed IDs; publish the manifest only after review.
5. Rebuild from an empty directory using the local ord endpoint and an independently pinned manifest SHA-256. Verify exact bytes.
6. Run reviewed local llama.cpp offline with a bounded prompt in isolation. Record versions and hashes; distinguish transport, inference and chain provenance.
7. For a separate proof-capable model, check generated Lean source in a resource-limited no-network environment with pinned toolchain and dependencies. Reject sorry and disallowed axioms; bind evidence to the exact theorem and source. AXIOM/HADES integration requires separate review.

No mainnet activation, wallet automation, payment, or claims of formal certification.
