import {
  encryptAmount,
  generateBlindingFactor,
  getPedersenCommitment,
} from '../src'

// Genesis secp256k1 keypair — a deterministic fixture (the ripple-keypairs `00`
// prefix stripped to the bare 32-byte scalar).
const PUBLIC_KEY =
  '0330E7FC9D56BB25D6893BA3F317AE5BCF33B3291BD63DB32654A313222F7FD020'

describe('primitives', () => {
  it('generateBlindingFactor returns a fresh 32-byte scalar', async () => {
    const first = await generateBlindingFactor()
    const second = await generateBlindingFactor()
    expect(first).toHaveLength(64)
    expect(first).not.toBe(second)
  })

  it('encryptAmount is deterministic for a fixed blinding factor', async () => {
    const blinding = await generateBlindingFactor()
    expect(await encryptAmount(42n, PUBLIC_KEY, blinding)).toBe(
      await encryptAmount(42n, PUBLIC_KEY, blinding),
    )
  })

  it('getPedersenCommitment is deterministic and 33 bytes', async () => {
    const blinding = await generateBlindingFactor()
    const commitment = await getPedersenCommitment(500n, blinding)
    expect(commitment).toHaveLength(66)
    expect(await getPedersenCommitment(500n, blinding)).toBe(commitment)
  })

  it('rejects a malformed public key', async () => {
    const blinding = await generateBlindingFactor()
    await expect(encryptAmount(1n, 'AABB', blinding)).rejects.toThrow(
      /publicKey/u,
    )
  })

  it('rejects an amount outside the unsigned 64-bit range', async () => {
    const blinding = await generateBlindingFactor()
    // 2^64 would wrap to 0 when marshalled to the WASM i64 param, silently
    // encrypting the wrong value; the wrapper rejects it instead.
    await expect(
      encryptAmount(2n ** 64n, PUBLIC_KEY, blinding),
    ).rejects.toThrow(/amount/u)
    await expect(encryptAmount(-1n, PUBLIC_KEY, blinding)).rejects.toThrow(
      /amount/u,
    )
    await expect(getPedersenCommitment(2n ** 64n, blinding)).rejects.toThrow(
      /amount/u,
    )
  })
})
