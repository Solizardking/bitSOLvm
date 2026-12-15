# Solana Code-In readback (research preview)

BitSOLvm's existing Bitcoin recipe binds the model identity. This optional read-only
adapter reconstructs the bytes of a **bounded** Solana Code-In inventory session
from finalized transaction history. It requires an independently pinned SHA-256.
No gateway, Hugging Face, wallet, signing, or writes on chain. Output is written
only if the complete reconstruction matches. This path does not yet boot a GGUF.

Decoder field layout: [IQ Labs Code-In IDL](https://github.com/IQCoreTeam/iqlabs-solana-sdk/blob/main/idl/code_in.json).
Only base64 inventory sessions of at most 512 chunks are supported; no large model
sessions, recursive manifests, inline data, or linked lists. This limit is a safety
budget, not a chain maximum. Public Solana RPC may throttle this read or prune history.
A gateway download is not a substitute for this acceptance test.

Run local tests:

    python3 -m unittest discover -s runtime -p test_recover_codein.py

Read the public tokenizer sample (1,059,962 bytes, 393 chunks; digest published by
[Weights.sol](https://github.com/NubsCarson/weights.sol)):

    python3 runtime/recover-codein.py \
      --sig 29pN9wNnhhXDnpr6qUtzwZxHd7zKwgsewzsiwN76xxayYeTaCArtK3YS8KCRnWLxZizCEs66i6XgSr3XU858r39Q \
      --sha256 e089ad92ba36837a0d31433e555c8f45fe601ab5c221d4f607ded32d9f7a4349 \
      --out ./vocab.recovered.json

Treat all downloaded files as untrusted. No external content is executed. Next:
complete cold readback with archival capacity, then select a license-cleared small
GGUF and prove full hash match plus an isolated local llama.cpp boot. No registry
migration or new inscription is part of this PR.
