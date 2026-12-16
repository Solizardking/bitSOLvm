# Bitcoin Bitmap references

The model registry preview includes a read-only Bitmap inspector at `/registry/#bitmap`.
BitSOLvm accepts canonical ASCII references: `404.bitmap` for a district (Bitcoin
block), or `0.404.bitmap` for a parcel (zero-based transaction index within a block).
It links to the referenced block but does not look up an inscription or wallet.

The inspector only parses the reference. It does not establish that the block or
transaction exists, find the first valid claim, check parcel parentage, or
identify the owner. It doesn't change model IDs, Solana accounts, or Bitcoin
inscriptions. The example values illustrate syntax; they do not associate any
model with that land.

Ownership-aware resolution would require a separately reviewed Ordinals/Bitmap
index, exact inscription and parent provenance, and explicit source and
as-of-block reporting. Don't use this preview as proof of ownership.

See [Bitmap Theory](https://gitbook.bitmap.land/bitmap-theory-whitepaper/theory).
