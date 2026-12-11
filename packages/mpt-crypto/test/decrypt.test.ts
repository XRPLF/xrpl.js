import {
  bitsFor,
  decryptAmount,
  decryptAmountBounded,
  decryptAmountWithBits,
  DEFAULT_DECRYPT_BITS,
  encryptAmount,
  generateBlindingFactor,
  MAX_DECRYPT_BITS,
} from '../src'

// Genesis secp256k1 keypair — a deterministic fixture (the ripple-keypairs `00`
// prefix stripped to the bare 32-byte scalar).
const PUBLIC_KEY =
  '0330E7FC9D56BB25D6893BA3F317AE5BCF33B3291BD63DB32654A313222F7FD020'
const PRIVATE_KEY =
  '1ACAAEDECE405B2A958212629E16F2EB46B153EEE94CDD350FDEFF52795525B7'
// A valid scalar that is not PUBLIC_KEY's private key.
const WRONG_PRIVATE_KEY =
  '2ACAAEDECE405B2A958212629E16F2EB46B153EEE94CDD350FDEFF52795525B7'

const U64_MAX = 2n ** 64n - 1n
const DEFAULT_WIDTH = 2n ** BigInt(DEFAULT_DECRYPT_BITS)

// Building a 2^40 lookup table takes tens of seconds, several times longer on
// a loaded CI runner.
const TABLE_BUILD_TIMEOUT_MS = 300_000

async function encrypt(amount: bigint): Promise<string> {
  return encryptAmount(amount, PUBLIC_KEY, await generateBlindingFactor())
}

describe('bitsFor', () => {
  it('is the smallest width that covers the bound', () => {
    expect(bitsFor(0n)).toBe(1)
    expect(bitsFor(1n)).toBe(1)
    expect(bitsFor(1000n)).toBe(10)
    expect(bitsFor(1024n)).toBe(11)
    expect(bitsFor(DEFAULT_WIDTH - 1n)).toBe(DEFAULT_DECRYPT_BITS)
    expect(bitsFor(DEFAULT_WIDTH)).toBe(DEFAULT_DECRYPT_BITS + 1)
    expect(bitsFor(2n ** 63n - 1n)).toBe(MAX_DECRYPT_BITS)
  })

  it('caps bounds above any MPT amount at the widest width', () => {
    expect(bitsFor(2n ** 63n)).toBe(MAX_DECRYPT_BITS)
    expect(bitsFor(U64_MAX)).toBe(MAX_DECRYPT_BITS)
  })

  it('rejects a bound outside the unsigned 64-bit range', () => {
    expect(() => bitsFor(-1n)).toThrow(/maxAmount/u)
    expect(() => bitsFor(U64_MAX + 1n)).toThrow(/maxAmount/u)
  })
})

// These run before anything builds the default table, so they exercise the
// small table that bounds below 2^24 use.
describe('decryptAmountBounded with a small bound', () => {
  it('encrypts then decrypts back to the original amount', async () => {
    // A ciphertext is 132 hex chars — the 66-byte (C1 || C2) ElGamal pair.
    await Promise.all(
      [0n, 1n, 1000n].map(async (amount) => {
        const ciphertext = await encrypt(amount)
        expect(ciphertext).toHaveLength(132)
        expect(await decryptAmountBounded(ciphertext, PRIVATE_KEY, 1000n)).toBe(
          amount,
        )
      }),
    )
  })

  it('decrypts the zero ciphertext with a zero bound', async () => {
    expect(await decryptAmountBounded(await encrypt(0n), PRIVATE_KEY, 0n)).toBe(
      0n,
    )
  })

  it('recovers amounts above the old 1,000,000 brute-force limit', async () => {
    const amount = 5_000_000n
    expect(
      await decryptAmountBounded(
        await encrypt(amount),
        PRIVATE_KEY,
        2n ** 24n - 1n,
      ),
    ).toBe(amount)
  })

  it('rejects an amount above the bound', async () => {
    // 1001 is inside the 10-bit search, so only the exact-bound check rejects
    // it; 2000 is outside the search altogether.
    await expect(
      decryptAmountBounded(await encrypt(1001n), PRIVATE_KEY, 1000n),
    ).rejects.toThrow(/maxAmount/u)
    await expect(
      decryptAmountBounded(await encrypt(2000n), PRIVATE_KEY, 1000n),
    ).rejects.toThrow(/maxAmount/u)
  })

  it('rejects a wrong private key', async () => {
    await expect(
      decryptAmountBounded(await encrypt(5n), WRONG_PRIVATE_KEY, 1000n),
    ).rejects.toThrow(/wrong private key/u)
  })

  it('rejects a bound outside the unsigned 64-bit range', async () => {
    const ciphertext = await encrypt(1n)
    await expect(
      decryptAmountBounded(ciphertext, PRIVATE_KEY, U64_MAX + 1n),
    ).rejects.toThrow(/maxAmount/u)
    await expect(
      decryptAmountBounded(ciphertext, PRIVATE_KEY, -1n),
    ).rejects.toThrow(/maxAmount/u)
  })

  it('rejects malformed hex inputs', async () => {
    const ciphertext = await encrypt(1n)
    await expect(
      decryptAmountBounded('AABB', PRIVATE_KEY, 1000n),
    ).rejects.toThrow(/ciphertext/u)
    await expect(
      decryptAmountBounded(ciphertext, 'AABB', 1000n),
    ).rejects.toThrow(/privateKey/u)
  })
})

describe('decryptAmountWithBits', () => {
  it('recovers amounts below 2^bits and rejects the rest', async () => {
    expect(
      await decryptAmountWithBits(await encrypt(1023n), PRIVATE_KEY, 10),
    ).toBe(1023n)
    await expect(
      decryptAmountWithBits(await encrypt(1024n), PRIVATE_KEY, 10),
    ).rejects.toThrow(/2\^10 or more/u)
  })

  it('searches with a caller-chosen table', async () => {
    expect(
      await decryptAmountWithBits(await encrypt(4242n), PRIVATE_KEY, 30, 12),
    ).toBe(4242n)
  })

  it('rejects a wrong private key', async () => {
    await expect(
      decryptAmountWithBits(await encrypt(5n), WRONG_PRIVATE_KEY, 10),
    ).rejects.toThrow(/wrong private key/u)
  })

  it('rejects out-of-range widths', async () => {
    const ciphertext = await encrypt(1n)
    await Promise.all(
      [0, MAX_DECRYPT_BITS + 1, -1, 10.5, Number.NaN].map(async (bits) =>
        expect(
          decryptAmountWithBits(ciphertext, PRIVATE_KEY, bits),
        ).rejects.toThrow(/bits must be an integer/u),
      ),
    )
    // l1 must be in [1, 32] and below bits.
    await Promise.all(
      [
        [30, 0],
        [40, 33],
        [30, 12.5],
      ].map(async ([bits, l1]) =>
        expect(
          decryptAmountWithBits(ciphertext, PRIVATE_KEY, bits, l1),
        ).rejects.toThrow(/l1 must be an integer/u),
      ),
    )
    await expect(
      decryptAmountWithBits(ciphertext, PRIVATE_KEY, 30, 30),
    ).rejects.toThrow(/l1 must be less than bits/u)
  })
})

describe('decryptAmount', () => {
  // Build the default table once so each test below times only its own search.
  beforeAll(async () => {
    expect(await decryptAmount(await encrypt(1n), PRIVATE_KEY)).toBe(1n)
  }, TABLE_BUILD_TIMEOUT_MS)

  it('recovers amounts above the old 1,000,000 brute-force limit', async () => {
    await Promise.all(
      [0n, 1_000_001n, 123_456_789n, DEFAULT_WIDTH - 1n].map(async (amount) =>
        expect(await decryptAmount(await encrypt(amount), PRIVATE_KEY)).toBe(
          amount,
        ),
      ),
    )
  })

  it('rejects an amount at or above the default width', async () => {
    await expect(
      decryptAmount(await encrypt(DEFAULT_WIDTH), PRIVATE_KEY),
    ).rejects.toThrow(/2\^40 or more/u)
  })

  it('rejects a wrong private key', async () => {
    await expect(
      decryptAmount(await encrypt(5n), WRONG_PRIVATE_KEY),
    ).rejects.toThrow(/wrong private key/u)
  })

  it('rejects malformed hex inputs', async () => {
    await expect(decryptAmount('AABB', PRIVATE_KEY)).rejects.toThrow(
      /ciphertext/u,
    )
    await expect(decryptAmount(await encrypt(1n), 'AABB')).rejects.toThrow(
      /privateKey/u,
    )
  })

  describe('decryptAmountBounded once the default table is built', () => {
    it('still decrypts under a small bound', async () => {
      expect(
        await decryptAmountBounded(await encrypt(1000n), PRIVATE_KEY, 1000n),
      ).toBe(1000n)
      await expect(
        decryptAmountBounded(await encrypt(1001n), PRIVATE_KEY, 1000n),
      ).rejects.toThrow(/maxAmount/u)
    })

    it('enforces the exact bound inside the default width', async () => {
      const bound = 2n ** 30n
      expect(
        await decryptAmountBounded(await encrypt(bound), PRIVATE_KEY, bound),
      ).toBe(bound)
      await expect(
        decryptAmountBounded(await encrypt(bound + 1n), PRIVATE_KEY, bound),
      ).rejects.toThrow(/maxAmount/u)
    })

    it('keeps small balances on the default table under a wide bound', async () => {
      // Building a wider table instead returns the same result but takes tens
      // of seconds, so the time limit is what catches a regression.
      const ciphertext = await encrypt(1234n)
      for (const bound of [2n ** 46n, 2n ** 50n, U64_MAX]) {
        const start = Date.now()
        // eslint-disable-next-line no-await-in-loop -- each bound is timed on its own
        expect(await decryptAmountBounded(ciphertext, PRIVATE_KEY, bound)).toBe(
          1234n,
        )
        expect(Date.now() - start).toBeLessThan(5000)
      }
    })

    it(
      'widens past the default width when the default table misses',
      async () => {
        const amount = DEFAULT_WIDTH + 7n
        expect(
          await decryptAmountBounded(
            await encrypt(amount),
            PRIVATE_KEY,
            amount,
          ),
        ).toBe(amount)
      },
      TABLE_BUILD_TIMEOUT_MS,
    )
  })
})
