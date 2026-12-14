# First BitSOLvm model inscription
Prepared locally; no signing, broadcasting, or weight redistribution.
The previous inference fixture is ggml-org/tiny-llamas stories260K.gguf at
99dd1a73db5a37100bd4ae633f4cfce6560e1567, exactly 1185376 bytes, SHA-256
047bf46455a544931cff6fef14d7910154c56afbc23ab1c5e56a72e69912c04b. Record
redistribution approval for the exact converted weights before any chain write,
including on Signet. This is a story model, not a Lean prover.

1. Run the offline packer against the approved GGUF. Expected transport
   fixture chunk sizes: 350000, 350000, 350000, 135376 bytes.
2. An owner-controlled Signet wallet can inscribe the four chunks after review.
   Read back confirmed IDs and bytes using the trusted Signet Ord instance.
3. Put their confirmed IDs in a JSON array in the packer's original order.
   Run node runtime/bitcoin-boot-finalize.mjs PACK_DIR IDS.json NEW_MANIFEST.json.
   The tool rehashes chunks and the whole GGUF and prints the manifest hash;
   it does not verify the IDs against the network. Keep the hash out-of-band.
4. Review and inscribe the finalized manifest. Rebuild from its confirmed
   inscription ID against loopback Ord, checking the pinned manifest SHA-256.
5. Run llama.cpp offline from the rebuilt file. Compare the final GGUF hash and
   report the wallet-confirmed network and inscription IDs separately.

The current loader deliberately limits the assembled model to 32 MB. The
SolanaOS Lean prover Q4 GGUF is over 4 GB. Bitcoin can anchor the verifier
bootstrap and exact model digest, but that would not publish the model
weights. A realistic fully on-chain first demonstration uses the tiny model.
