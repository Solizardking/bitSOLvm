# Genesis retrieval

Run `node --test runtime/verify-genesis-weights.test.mjs runtime/genesis-merkle.test.mjs` before retrieval. Node 22+ required.

With explicit bandwidth and disk approval, run `node runtime/retrieve-genesis.mjs --download ./new-genesis-output`. Requires at least 4.23 GB free disk plus filesystem overhead. No authentication, inference, wallet access or transaction submission. Failed retrieval removes partial data. Successful retrieval writes verified/model.gguf and verified/merkle.json. Do not commit either file to GitHub.

Independently repeat `node runtime/genesis-merkle.mjs ./new-genesis-output/verified/model.gguf` and compare the complete JSON with merkle.json. Review the exact revision's license and provenance separately. The root is unanchored; do not claim Bitcoin chunk commitments until a separate confirmed inscription is verified. No fallback model or revision is accepted.
