# Cross-chain Genesis: read-only pilot

The static explorer is served from web/registry/. Its JSON catalog pins two exact
GGUF file descriptors using public source metadata. It does not download or
validate weights. Each live check compares a known reveal witness with pinned
bytes and relays the explorer's confirmation state; this is not consensus or
independent full-node verification.

- Lean Prover is a pinned recipe, not a model-registration envelope.
- HauHau's commit is 1258a88d4059832e4f75173e41a400b389edf4012d519fc04cbe0eedb9125768.
  The actual reveal is ac72badc9852b16f51f29e8025153962306882c5e8345ba26cd6aac7ef83aa44.
  It contains 146 bytes of pretty JSON in a text/plain Ordinals envelope with
  no tag 7. The body model ID is a claim; it is not independently rederived by
  this pilot and is not promoted to a strict registration.
- No Solana registration, asset/license approval, proof or inference is implied.

Next gate: publish an unambiguous model-ID serializer and cross-language fixture
before fixing PDA derivation. Then use an isolated Pinocchio prototype with
immutable model, separate authority-scoped observation records, no funding or
transaction broadcast, and LiteSVM cases for first-write, duplicate and
mismatched ID rejection. A Bitcoin anchor is an observation unless admitted
under a separately specified trust policy. Only after Lean kernel replay,
independent review and devnet readback should mainnet be considered.

## Proposed native rehearsal contract (not deployed)

Start with one instruction, RegisterGenesis, and one model PDA. A signer is
only the account creation payer. The program must write the pinned tuple, not
accept caller-provided observations. Use seed ["model-v1", recipe SHA-256]
for the Lean Prover recipe. For HauHau, the body-claimed ID is not an accepted
recipe digest or authenticated anchor; leave it discoverable in the catalog
but ineligible for this instruction. Don't change this namespace later to
mean arbitrary manifest IDs.

Candidate account bytes, 128 total:
- 0..8: ASCII magic BMRMODL1
- 8: layout version (1); 9: canonical bump
- 10: Bitcoin mainnet enum (1); 11: zero
- 12..16: recipe byte count (u32 little-endian)
- 16..48: reveal txid, 32 bytes in explorer display order
- 48..52: inscription index (u32 little-endian)
- 52..84: SHA-256 of the exact recipe
- 84..116: SHA-256 of the exact GGUF
- 116..124: GGUF byte count (u64 little-endian)
- 124..128: zero

Reject mismatched canonical PDA, wrong account owner or program, unreviewed
instruction data, missing payer signature, and duplicate initialization without
state mutation. Include a canonical prefunded PDA case; do not permit a funded
system account to squat the address. No update, withdraw, close, realloc, or
mutable security flags in v1. An upgrade authority can still alter program
semantics until independently verified otherwise.

formal/ModelRegistry.lean is an abstract transition model reviewed with Lean
4.36.0. It proves exact first-write, no overwrite, wrong-key rejection and
preservation of unrelated entries; the print-axioms output listed only propext.
It does not prove serialization, PDA derivation, program behavior or Bitcoin
acceptance. Require a pinned clean SBF build, shared byte vectors, and LiteSVM
negative tests against that exact ELF. Then require authorized devnet rehearsal,
finalized account/owner/authority readback and independent artifact review.
