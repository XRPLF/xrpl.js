import { ELGAMAL_TOTAL_SIZE, PRIVKEY_SIZE } from './constants'
import { hexToBytes } from './hex'
import { assertUint64 } from './internal'
import { WasmModule } from './module'
import { withModule } from './runtime'

const U64_BYTES = 8

/**
 * Search width, in bits, that {@link decryptAmount} covers: amounts in
 * `[0, 2^40)`. Matches mpt-crypto's `MPT_BSGS_DEFAULT_BITS_TOTAL`.
 */
export const DEFAULT_DECRYPT_BITS = 40

/**
 * Largest search width {@link decryptAmountWithBits} accepts; MPT amounts never
 * exceed `2^63 - 1`.
 */
export const MAX_DECRYPT_BITS = 63

// Largest baby-step width mpt-crypto accepts (its `kMPT_BSGS_L1_LIMIT`).
const MAX_DECRYPT_L1 = 32

// Widths up to this share mpt-crypto's smallest lookup table
// (`kMPT_BSGS_MIN_BITS`), which builds in about 0.1 s where the default table
// takes tens of seconds.
const SMALL_DECRYPT_BITS = 24

// Baby-step width `decryptAmountBounded` uses beyond the default width. The WASM
// heap is capped at 128 MB and the default table stays allocated, so 22 (the
// default table's own `l1`) is the largest that still fits beside it; mpt-crypto's
// automatic choice is larger from 42 bits up and fails to allocate.
const WIDE_DECRYPT_L1 = 22

// Once true, `decryptAmountBounded` sends small bounds to the default table
// instead of the smallest one: the default table exists by then, or a wide table
// holds the slot the smallest one would evict. It only steers the choice of
// table, so a wrong value costs time, never correctness.
let shouldSkipSmallTable = false

/** A non-default search: its width and, optionally, a caller-chosen table. */
interface SearchWidth {
  bits: number
  l1?: number
}

/** WASM heap offsets of one decrypt call's arguments. */
interface DecryptPointers {
  ciphertext: number
  privkey: number
  outAmount: number
}

/**
 * Call the WASM decrypt entry point that matches a search width.
 *
 * @param mod - The loaded WASM module.
 * @param ptrs - The call's argument pointers.
 * @param width - The search width, or `undefined` for the default 2^40 search.
 * @returns The C return code: 0 on success.
 */
function callDecrypt(
  mod: WasmModule,
  ptrs: DecryptPointers,
  width?: SearchWidth,
): number {
  const { ciphertext, privkey, outAmount } = ptrs
  if (width == null) {
    return mod._mpt_decrypt_amount(ciphertext, privkey, outAmount)
  }
  if (width.l1 == null) {
    return mod._mpt_decrypt_amount_with_bits_total(
      ciphertext,
      privkey,
      width.bits,
      outAmount,
    )
  }
  return mod._mpt_decrypt_amount_with_l1_bits_total(
    ciphertext,
    privkey,
    width.bits,
    width.l1,
    outAmount,
  )
}

/**
 * Run a WASM decrypt over hex inputs.
 *
 * @param ciphertext - The 66-byte hex ciphertext.
 * @param privateKey - The 32-byte hex private key.
 * @param width - The search width, or `undefined` for the default 2^40 search.
 * @returns The decrypted amount, or `undefined` when the WASM call fails.
 * @throws If the hex inputs are malformed.
 */
async function tryDecrypt(
  ciphertext: string,
  privateKey: string,
  width?: SearchWidth,
): Promise<bigint | undefined> {
  const ct = hexToBytes(ciphertext, 'ciphertext', ELGAMAL_TOTAL_SIZE)
  const priv = hexToBytes(privateKey, 'privateKey', PRIVKEY_SIZE)
  return withModule((mod, marshaller) => {
    const ptrs = {
      ciphertext: marshaller.allocBytes(ct),
      privkey: marshaller.allocBytes(priv),
      outAmount: marshaller.alloc(U64_BYTES),
    }
    // Wipe the transient JS copy; WASM scratch is zeroed on dispose().
    priv.fill(0)
    const rc = callDecrypt(mod, ptrs, width)
    if (width == null ? rc === 0 : width.bits > DEFAULT_DECRYPT_BITS) {
      shouldSkipSmallTable = true
    }
    return rc === 0 ? marshaller.readU64(ptrs.outAmount) : undefined
  })
}

/**
 * Assert that a search or baby-step width is an integer in `[1, max]`.
 *
 * @param value - The width to check.
 * @param label - A human-readable name used in error messages.
 * @param max - Inclusive upper bound.
 * @throws If `value` is not an integer in `[1, max]`.
 */
function assertWidth(value: number, label: string, max: number): void {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new Error(`${label} must be an integer in [1, ${max}] (got ${value})`)
  }
}

/**
 * Smallest search width whose range `[0, 2^bits)` contains `maxAmount`, capped
 * at {@link MAX_DECRYPT_BITS} since MPT amounts never exceed `2^63 - 1`.
 *
 * @param maxAmount - An upper bound on the amount (e.g. the issuance's
 *   `ConfidentialOutstandingAmount`).
 * @returns The width in bits, in `[1, 63]`.
 * @throws If `maxAmount` is outside the unsigned 64-bit range.
 */
export function bitsFor(maxAmount: bigint): number {
  assertUint64(maxAmount, 'maxAmount')
  return Math.min(Math.max(maxAmount.toString(2).length, 1), MAX_DECRYPT_BITS)
}

/**
 * Decrypt an ElGamal ciphertext with a private key, recovering an amount in
 * `[0, 2^40)`.
 *
 * Uses mpt-crypto's Baby-Step Giant-Step solver. The first call builds a lookup
 * table, which takes tens of seconds, blocks the thread it runs on, and grows
 * the WASM heap to about 64 MB; later calls reuse the table and take well under
 * a millisecond for small amounts, up to about a second near `2^40`. The table
 * lives in memory only, so every page load or process builds it again.
 *
 * Decryption is not constant-time: it takes longer for larger amounts, so do
 * not let an untrusted party time it. A failed decrypt (a wrong key, or an
 * amount of `2^40` or more) searches the whole width before returning.
 *
 * For amounts that may be `2^40` or more, or when an upper bound on the amount
 * is known, use {@link decryptAmountBounded}.
 *
 * @param ciphertext - The 66-byte hex ciphertext.
 * @param privateKey - The 32-byte hex private key.
 * @returns The decrypted integer amount.
 * @throws If inputs are malformed, the key is not the recipient's, or the amount
 * is `2^40` or more.
 */
export async function decryptAmount(
  ciphertext: string,
  privateKey: string,
): Promise<bigint> {
  const amount = await tryDecrypt(ciphertext, privateKey)
  if (amount == null) {
    throw new Error(
      'mpt_decrypt_amount failed: malformed input, wrong private key, or an ' +
        `amount of 2^${DEFAULT_DECRYPT_BITS} or more`,
    )
  }
  return amount
}

/**
 * Decrypt an ElGamal ciphertext known to encrypt an amount below `2^bits`.
 *
 * The first call for a width builds its lookup table, and wider widths take
 * longer to build and to search. Besides the default width's table, mpt-crypto
 * keeps only the most recently used one, so alternating between other widths
 * (or `l1` values) rebuilds it each time. Not constant-time; see
 * {@link decryptAmount}.
 *
 * The WASM heap is capped at 128 MB. The table mpt-crypto chooses for a width
 * does not fit from 44 bits up, or from 42 bits once the default table has been
 * built, and the call then fails. Pass a smaller `l1` to search such widths with
 * a smaller table, more slowly: each step down halves the table and doubles the
 * worst-case search. {@link decryptAmountBounded} does this for you.
 *
 * @param ciphertext - The 66-byte hex ciphertext.
 * @param privateKey - The 32-byte hex private key.
 * @param bits - Search width in bits, in `[1, 63]`. {@link bitsFor} derives it
 *   from a known upper bound.
 * @param l1 - Optional baby-step width, in `[1, 32]` and below `bits`: the
 *   lookup table holds `2^(l1 - 1)` entries. Chosen from `bits` when omitted.
 * @returns The decrypted integer amount.
 * @throws If inputs are malformed, the key is not the recipient's, the amount is
 * `2^bits` or more, or the lookup table does not fit in the WASM heap.
 */
// eslint-disable-next-line max-params -- mirrors the C signature: ciphertext, key, and the two table widths
export async function decryptAmountWithBits(
  ciphertext: string,
  privateKey: string,
  bits: number,
  l1?: number,
): Promise<bigint> {
  assertWidth(bits, 'bits', MAX_DECRYPT_BITS)
  if (l1 != null) {
    assertWidth(l1, 'l1', MAX_DECRYPT_L1)
    if (l1 >= bits) {
      throw new Error(`l1 must be less than bits (got l1 ${l1}, bits ${bits})`)
    }
  }
  const amount = await tryDecrypt(ciphertext, privateKey, { bits, l1 })
  if (amount == null) {
    throw new Error(
      'mpt_decrypt_amount_with_bits_total failed: malformed input, wrong ' +
        `private key, an amount of 2^${bits} or more, or a lookup table too ` +
        'large for the WASM heap',
    )
  }
  return amount
}

/**
 * Decrypt an ElGamal ciphertext known to encrypt at most `maxAmount` (e.g. a
 * confidential balance and its issuance's `ConfidentialOutstandingAmount`).
 *
 * The bound picks the cheapest lookup table that can hold the answer:
 *
 * - Below `2^24`, and while the default table has not been built yet, it
 *   searches with mpt-crypto's smallest table, which builds in about 0.1 s.
 * - Otherwise it tries the default `2^40` table first (see {@link decryptAmount}
 *   for its one-time build cost), so an amount below `2^40` never needs a wider
 *   table however large `maxAmount` is.
 * - Only when that misses and `maxAmount` is `2^40` or more does it search the
 *   smallest width that covers `maxAmount`. That builds a second table as large
 *   as the default one and can take very long: the worst case doubles with each
 *   bit, from seconds at 41 bits to minutes near 48 and hours beyond 52, all on
 *   the calling thread.
 *
 * A wrong key misses too, so with a bound of `2^40` or more it pays for that
 * wide search. Check the key against the one registered on the ledger first, as
 * the `xrpl` confidential builders do, and pass the tightest bound you have.
 * Not constant-time; see {@link decryptAmount}.
 *
 * @param ciphertext - The 66-byte hex ciphertext.
 * @param privateKey - The 32-byte hex private key.
 * @param maxAmount - Inclusive upper bound on the encrypted amount.
 * @returns The decrypted integer amount, at most `maxAmount`.
 * @throws If inputs are malformed, the key is not the recipient's, or the amount
 * is above `maxAmount`.
 */
export async function decryptAmountBounded(
  ciphertext: string,
  privateKey: string,
  maxAmount: bigint,
): Promise<bigint> {
  const bits = bitsFor(maxAmount)
  let amount: bigint | undefined
  if (bits <= SMALL_DECRYPT_BITS && !shouldSkipSmallTable) {
    amount = await tryDecrypt(ciphertext, privateKey, { bits })
  } else {
    amount = await tryDecrypt(ciphertext, privateKey)
    if (amount == null && bits > DEFAULT_DECRYPT_BITS) {
      amount = await tryDecrypt(ciphertext, privateKey, {
        bits,
        l1: WIDE_DECRYPT_L1,
      })
    }
  }
  // Each search covers a power-of-two range; enforce the exact bound.
  if (amount == null || amount > maxAmount) {
    throw new Error(
      'decryptAmountBounded failed: malformed input, wrong private key, or ' +
        `an amount above maxAmount (${maxAmount})`,
    )
  }
  return amount
}
