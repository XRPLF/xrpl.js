# @xrplf/mpt-crypto Release History

Subscribe to [the **xrpl-announce** mailing list](https://groups.google.com/g/xrpl-announce) for release announcements. We recommend that `@xrplf/mpt-crypto` users stay up-to-date with the latest stable release.

## Unreleased

### BREAKING CHANGES

- Drop support for Node.js 18 and 20. Node.js 20 reached end-of-life on April 30, 2026. The package now requires Node.js 22.12.0 or later.

## Unreleased

### BREAKING CHANGES

- `decryptAmount(ciphertext, privateKey)` no longer takes `rangeHigh`. It now recovers any amount below 2^40. To decrypt against an upper bound, as `rangeHigh` did, call the new `decryptAmountBounded(ciphertext, privateKey, maxAmount)`. A JavaScript caller that still passes a third argument to `decryptAmount` gets no error: the argument is ignored.
- The first decrypt builds a lookup table and blocks the thread while it does: about 0.1 s for `decryptAmountBounded` with a bound below 2^24, tens of seconds otherwise. Later decrypts reuse the table. See [Decrypting amounts](./README.md#decrypting-amounts).

### Added

- Decryption uses mpt-crypto's Baby-Step Giant-Step solver instead of a brute-force search, so any MPT amount can be decrypted. The old search took about 3 s per 1,000,000 of range.
- `decryptAmountBounded` decrypts an amount known to be at most `maxAmount` (for a confidential balance, the issuance's `ConfidentialOutstandingAmount`), using the cheapest lookup table that can hold the answer.
- `decryptAmountWithBits` decrypts an amount below 2^`bits`, with an optional baby-step width `l1` to trade lookup-table memory for search time. `bitsFor` derives `bits` from an upper bound. `DEFAULT_DECRYPT_BITS` and `MAX_DECRYPT_BITS` give the default and widest search widths.

### Changed

- The vendored WASM is built from mpt-crypto 1.1.0-rc1, a pre-release.

## 0.1.1 (2026-08-20)

### Fixed

- Browser bundling: the Node ESM glue (`mpt_crypto.mjs`) contains a Node-only `await import("node:module")` that browser bundlers reject at build time. Added a `node:`-free browser glue (`mpt_crypto.web.mjs`), selected via the package's `browser` export condition, so bundlers (webpack, Vite, …) and browsers resolve a working module. The package now ships three WASM glues — CommonJS (Node `require`), ESM (Node `import`), and browser — chosen automatically per environment.

## 0.1.0 (2026-08-16)

### Added

- Initial release: Confidential MPT (XLS-0096) cryptographic primitives for the XRP Ledger — EC-ElGamal encryption, Pedersen commitments, per-transaction context hashes, and zero-knowledge proofs — exposed as a hex-in / hex-out TypeScript API over a vendored WebAssembly build of the reference [`XRPLF/mpt-crypto`](https://github.com/XRPLF/mpt-crypto) C library. Ships a CommonJS and an ES-module WASM glue for Node.
