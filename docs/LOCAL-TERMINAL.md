# Local terminal

Status: implemented. A fully offline, read-only terminal for inspecting
boot manifests on the operator's own machine.

```sh
node runtime/local-terminal.mjs ./manifests
# or piped:
printf 'help\nresolve <root-manifest-id> <root-sha256>\n' | node runtime/local-terminal.mjs ./manifests
```

Commands: `help`, `limits`, `bitmap <reference>`, `hash <file>`,
`validate <file>`, `resolve <manifest-id> [sha256]`, `quit`.

## Boundaries

- **No network at all.** There is no fetch or socket in the terminal
  module. Remote readbacks (for example the TRAC Bitmap district lookup)
  stay with their own explicit commands and are not part of the terminal.
- **Read-only.** No signing, wallet access, broadcasting, or file
  writes. Commands only read, hash, validate, and resolve.
- **Sandboxed files.** All reads stay inside the manifest directory
  given at startup. Manifests are read as `<id>.json`, and the id must
  match the inscription-id shape before any path is built; `hash` and
  `validate` accept bare file names only (no separators, no `..`).
- **Caps.** Per-manifest 64,000 bytes; hashed files up to 32,000,000
  bytes; recursive resolution uses the bounded-traversal limits in
  [docs/RECURSIVE-MANIFESTS.md](RECURSIVE-MANIFESTS.md).
- **Bitmap is syntax-only** in the terminal: it checks the reference
  grammar and reports `claimChecked: false, ownershipChecked: false`.
  It establishes nothing about existence, first claim, parentage, or
  ownership.

## Parity

This module and its tests are kept byte-identical in the public
BitSOLvm repository and the private BitSOLvm-Core repository, the same
convention as `bitmap.mjs`, `bitmap-index.mjs`, and
`recursive-manifest.mjs`. Change both copies together or neither.
