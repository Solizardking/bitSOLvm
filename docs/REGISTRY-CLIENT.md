# Registry operator client (unsigned)

`runtime/registry-client.mjs` and `runtime/registry-client-cli.mjs`. Zero dependencies, Node 22+.
Implements the "missing release tooling" item in Solana.md section 3. It is a rehearsal tool.
No program ID, model PDA or transaction is claimed for mainnet, and mainnet is refused unless the owner passes
`--allow-mainnet` after the runbook's GO gate.

What it does
- `derive`: canonical PDA + bump from seeds `"model-v1"` and the 32 decoded recipe bytes.
- `build`: checks the cluster genesis hash, then emits the unsigned legacy message: payer (signer, writable), PDA
  (writable), System Program (read-only), registry program; one instruction, data `00`.
- `inspect`: strict re-parse of a message before the owner signs. Any extra account, flag, byte of data or non-canonical PDA fails.
- `simulate`: unsigned `simulateTransaction` (no signature verification); refuses if the PDA already exists.
- `attach`: takes a signature produced in the owner's own signer, verifies it against the payer over the exact message, and returns wire bytes. It never reads a key and never sends.
- `verify`: finalized `getAccountInfo` readback; compares owner, non-executable, rent, length and all 128 bytes; prints the account SHA-256 for the receipt.

What it deliberately does not do: hold keys, sign, broadcast, deploy, or compare the deployed ELF to the pinned ELF (do that per runbook step 2).

Example (devnet): `node runtime/registry-client-cli.mjs build --cluster devnet --rpc <devnet-url> --program <ID> --payer <ADDR>`.

Tests: `npm test`. PDA and message bytes are checked against `@solana/web3.js` reference vectors in
`runtime/fixtures/registry-client-vectors.json`. These are not substitutes for the LiteSVM and devnet gates.
