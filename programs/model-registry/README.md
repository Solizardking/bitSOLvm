# Native model registry candidate

RegisterGenesis is discriminator 0, with exactly three accounts: a writable
system-owned signer payer, writable canonical model PDA, and System Program.
There is no model input, publication, update, withdrawal, or close path.
The candidate hard-pins Lean Prover's existing recipe and does not accept
HauHau's untagged Bitcoin observation as registration.

Host serializer: two passing rustc tests. Pinocchio CPI handler: source only,
not compiled or tested against SBF. Offline dependency resolution could not
find Pinocchio in the local Cargo cache. Do not deploy. Before rehearsal:
resolve and lock dependencies, pin SBF tooling, verify emitted ELF digest,
then test canonical creation, malformed input, duplicate and pre-funded
cases, signer and owner checks in LiteSVM against that exact binary.
