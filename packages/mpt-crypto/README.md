# @xrplf/mpt-crypto

Cryptographic primitives for **Confidential MPT (XLS-0096)** on the XRP Ledger,
exposed as a small **hex-in / hex-out** TypeScript API over a vendored
WebAssembly build of the reference C crypto library.

This package ships as a dependency of `xrpl`, but it is **lazily loaded**: the
[`xrpl/confidential`](../xrpl/src/confidential) builders reach it through a
dynamic import, so bundlers code-split its ~2 MB WASM into a separate chunk and
apps that never assemble a Confidential MPT transaction never load it. You
typically interact with those builders rather than calling this package directly.

## What it provides

Confidential MPT replaces a public MPT balance with **EC-ElGamal ciphertexts**
on-ledger and uses **zero-knowledge proofs** so validators can verify transfers
(no overdraft, amounts conserved) without seeing the amounts. This package
exposes the building blocks:

- **Encryption** — `encryptAmount` (EC-ElGamal over secp256k1).
- **Decryption** — `decryptAmount`, `decryptAmountBounded`,
  `decryptAmountWithBits`, `bitsFor` (Baby-Step Giant-Step; see
  [Decrypting amounts](#decrypting-amounts)).
- **Commitments** — `getPedersenCommitment`, `generateBlindingFactor`.
- **Context hashes** — `getConvertContextHash`, `getConvertBackContextHash`,
  `getSendContextHash`, `getClawbackContextHash`. Each binds a proof to a
  specific transaction (account, issuance, sequence, …).
- **Proofs** — `getConvertProof`, `getConvertBackProof`,
  `getConfidentialSendProof`, `getClawbackProof`.
- **Constants** — the fixed byte sizes (`PUBKEY_SIZE`, `ELGAMAL_TOTAL_SIZE`, the
  per-transaction proof sizes, …) and the `bytesToHex` / `hexToBytes` helpers.

## Conventions

- Every byte argument and return value is an **uppercase, even-length hex
  string** with no `0x` prefix (matching the rest of `xrpl.js`).
- Integer amounts are **`bigint`**, to losslessly carry the full `uint64_t`
  range.
- Keys are a **secp256k1 keypair** (32-byte private key, 33-byte compressed
  public key) — the same curve as a secp256k1 signing key, but a distinct key
  used only for encryption. Generate one with `ripple-keypairs`
  (`deriveKeypair(generateSeed({ algorithm: 'ecdsa-secp256k1' }))`).
- The WASM module is loaded once and cached on first use, so depending on this
  package costs nothing until a confidential operation is actually invoked.

## Usage

```ts
import {
  encryptAmount,
  decryptAmountBounded,
  generateBlindingFactor,
} from '@xrplf/mpt-crypto'

const blinding = await generateBlindingFactor()
const ciphertext = await encryptAmount(1000n, publicKey, blinding)
// The third argument is an upper bound on the amount, e.g. the issuance's
// `ConfidentialOutstandingAmount` for a confidential balance.
const amount = await decryptAmountBounded(ciphertext, privateKey, 10_000n) // 1000n
```

## Decrypting amounts

An ElGamal ciphertext hides its amount in an elliptic-curve point, so decrypting
means searching for the amount. mpt-crypto does this with a Baby-Step Giant-Step
solver: it builds a lookup table once, then each decrypt is a short search.

| Function | Recovers | Lookup table |
| --- | --- | --- |
| `decryptAmount(ciphertext, privateKey)` | amounts below 2^40 | the default table |
| `decryptAmountBounded(ciphertext, privateKey, maxAmount)` | amounts up to `maxAmount` | the cheapest table that can hold the answer |
| `decryptAmountWithBits(ciphertext, privateKey, bits, l1?)` | amounts below 2^`bits` | the table for that width, or one sized by `l1` |

Prefer `decryptAmountBounded` whenever you know an upper bound. It works like
this:

- **A bound below 2^24** searches with the smallest table, which builds in about
  0.1 s.
- **Any other bound** uses the default table. Building it takes tens of seconds
  (about 17 s on an Apple M4 Pro) and grows the WASM heap to about 64 MB. Once it
  exists, every bound uses it, including the small ones.
- **A bound of 2^40 or more** still tries the default table first, so an amount
  below 2^40 never needs a wider one. Only when that misses does it search the
  width that covers the bound. That builds a second table of the same size, and
  the worst case doubles with each bit: seconds at 41 bits, minutes near 48,
  hours beyond 52.

What to plan for:

- **Building a table blocks the thread.** WASM calls are synchronous, so in a
  browser the page freezes for the duration. Run decryption in a Web Worker if
  your bounds reach 2^24. A table belongs to the WASM instance that built it, so
  decrypt in the same worker that built it.
- **Tables are not kept between runs.** They live in the WASM heap, so every page
  load or process builds them again.
- **A wrong key searches the whole width before failing.** With a bound of 2^40
  or more that is the slow wide search. Check the private key against the key
  registered on the ledger before decrypting; the `xrpl` builders do.
- **Decryption is not constant-time.** It takes longer for larger amounts, so
  don't let an untrusted party time it.
- **The WASM heap is capped at 128 MB.** `decryptAmountWithBits` lets mpt-crypto
  size the table from `bits`, and that table does not fit from 44 bits up (42
  once the default table is built). Pass a smaller `l1` to search those widths
  with a smaller table, more slowly; `decryptAmountBounded` already does.

## The vendored WASM

`wasm/mpt_crypto.{js,mjs,wasm}` is an Emscripten build of the reference
`mpt-crypto` C library ([`XRPLF/mpt-crypto`](https://github.com/XRPLF/mpt-crypto)),
the same library `rippled` links. A single `.wasm` is wrapped by three glues built
from it — `mpt_crypto.js` (CommonJS, for Node / `require`), `mpt_crypto.mjs` (ES
module, for Node / `import`), and `mpt_crypto.web.mjs` (ES module with no `node:`
imports, for bundlers / browsers) — so the module loads in every environment.

The exact `mpt-crypto` release these are built from is pinned in
[`MPT_CRYPTO_VERSION`](./MPT_CRYPTO_VERSION). The npm release pipeline downloads
that release's WASM bundle and vendors it into `wasm/` before publishing (via
[`scripts/fetch-wasm.sh`](./scripts/fetch-wasm.sh)), so the published package
always carries the exact WASM for the pinned tag — never fetched at the
consumer's install time.

**The pinned version must stay in lockstep with the `mpt-crypto` version that
`rippled` pins** — a mismatch produces valid-looking transactions that `rippled`
rejects with `tecBAD_PROOF`. To update:

1. Find the version `rippled` pins in its `conanfile.py` (e.g. `mpt-crypto/1.0.2`).
2. Set that tag in [`MPT_CRYPTO_VERSION`](./MPT_CRYPTO_VERSION).
3. Run `npm run fetch:wasm` to vendor the matching WASM locally (the release
   pipeline does the same automatically).

`fetch-wasm.sh` verifies the bundle's `SHA256SUMS` manifest when the release
ships one; integrity of the published npm package is further covered by the npm
package hash.
