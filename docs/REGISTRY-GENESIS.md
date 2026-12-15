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
