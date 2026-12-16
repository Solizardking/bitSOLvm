# Recursive manifests with bounded traversal

Status: implemented as a research-preview resolver. It reads manifests
only; it does not fetch chunk payloads, write files, sign, or broadcast.

`runtime/recursive-manifest.mjs` resolves a tree of boot manifests into
one ordered chunk plan:

- A `lean-ordinal-boot/v1` manifest is a leaf and keeps its existing
  meaning (its chunks must total its own model descriptor).
- A `lean-ordinal-boot/v2` manifest lists ordered `parts`. A part is
  either an inline `chunk` (`id`, `sha256`, `bytes`) or a `manifest`
  reference (`id` + `sha256` pin of the referenced manifest's exact raw
  bytes). The root v2 manifest must carry the model descriptor; the
  flattened totals must match it exactly.
- Traversal is depth-first, in listed order. Every referenced manifest
  is digest-checked before it is parsed.

Bounds (all fail closed, before any chunk payload is fetched):

| Bound | Limit |
| --- | --- |
| Traversal depth | 4 |
| Manifests per tree | 16 |
| Chunks total | 96 |
| Total model bytes | 32,000,000 |
| Raw bytes per manifest | 64,000 |
| Parts per manifest | 32 |
| Bytes per chunk | 384,000 |

A manifest id may appear at most once in the whole tree — cycles and
diamond repeats are both rejected — and a chunk inscription id may
appear at most once across all leaves. An unavailable, mismatched, or
oversized manifest is an error, never an empty plan.

## Use

Offline, with an injected reader (see the tests):

```js
import { resolveRecursiveManifest } from './runtime/recursive-manifest.mjs';
const plan = await resolveRecursiveManifest({
  rootId, expectedRootSha, readManifest: async id => rawBytesFor(id),
});
```

Against a loopback ord server, mirroring `bitcoin-boot.mjs`:

```sh
node runtime/recursive-manifest.mjs http://127.0.0.1:8080 ROOT_MANIFEST_ID [ROOT_MANIFEST_SHA256]
```

This prints the flattened plan (ordered chunks with the manifest path
each came through, plus traversal stats). Assembling model bytes from a
plan stays with the existing v1 loader flow and its review gates; a
digest proves byte integrity relative to a pin, not model safety or
authorship.

## Parity

This module and its tests are kept byte-identical in the public
BitSOLvm repository and the private BitSOLvm-Core repository, the same
convention as `bitmap.mjs` / `bitmap-index.mjs`. Change both copies
together or neither.
