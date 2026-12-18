# Devnet rehearsal: unsigned command sheet

You run every step below on your own machine with a throwaway **devnet-only** payer. This sheet holds no key, no program ID and no result.
Nothing here was run against devnet. Replace `<...>` values yourself. Never reuse the payer or the program keypair for mainnet.

0. Rebuild and check the ELF: `scripts/reproduce-elf.sh` must print `MATCH`. The built ELF is under the work dir it prints.
1. Fresh keys: `solana-keygen new --no-bip39-passphrase -o devnet-payer.json` and `... -o devnet-program.json`. Keep both out of git.
2. Fund the payer on devnet only: `solana airdrop 2 $(solana-keygen pubkey devnet-payer.json) --url devnet` (or the devnet faucet).
3. Deploy (you sign, locally): `solana program deploy <path-to-model_registry.so> --program-id devnet-program.json --keypair devnet-payer.json --url devnet`.
4. Check the deployed bytes: `solana program dump <PROGRAM_ID> dumped.so --url devnet`, then `sha256sum dumped.so`. Compare it with the pinned `5cdb6396d233e7731dd329f347338961c2a885ee21e510fe422e7c451599e293` (trailing zero padding can differ; compare the ELF length-trimmed and note it).
5. Derive the PDA: `node runtime/registry-client-cli.mjs derive --program <PROGRAM_ID>`
6. Build the unsigned message: `node runtime/registry-client-cli.mjs build --cluster devnet --rpc https://api.devnet.solana.com --program <PROGRAM_ID> --payer <PAYER_ADDRESS>` (checks the devnet genesis hash `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`).
7. Inspect it: `... inspect` on that message. Any extra account or data byte must fail it. Then `... simulate`.
8. Sign the message in your own signer (the client never reads a key). Pass the signature to `... attach`, then send the wire bytes yourself.
9. Read back, finalized: `... verify`. Keep the printed account SHA-256 for the receipt.

Pass criteria: ELF `MATCH`; dumped program equals the pinned ELF; simulate succeeds only before registration; verify matches all 128 account bytes. If any step differs, stop and record it. Mainnet stays NO-GO per Solana.md.
Signet (Bitcoin) needs an ord setup and a wallet you control; this sheet doesn't cover it.
