import {
  BLINDING_FACTOR_SIZE,
  ELGAMAL_TOTAL_SIZE,
  PEDERSEN_COMMIT_SIZE,
  PUBKEY_SIZE,
} from './constants'
import { bytesToHex, hexToBytes } from './hex'
import { assertUint64 } from './internal'
import { withModule } from './runtime'

/**
 * Generate a 32-byte blinding factor / ElGamal randomness scalar.
 *
 * @returns The hex-encoded blinding factor.
 * @throws If the underlying WASM call fails.
 */
export async function generateBlindingFactor(): Promise<string> {
  return withModule((mod, marshaller) => {
    const ptr = marshaller.alloc(BLINDING_FACTOR_SIZE)
    if (mod._mpt_generate_blinding_factor(ptr) !== 0) {
      throw new Error('mpt_generate_blinding_factor failed')
    }
    return bytesToHex(marshaller.readBytes(ptr, BLINDING_FACTOR_SIZE))
  })
}

/**
 * ElGamal-encrypt an amount under a public key.
 *
 * @param amount - The integer amount to encrypt.
 * @param publicKey - The 33-byte hex public key.
 * @param blindingFactor - The 32-byte hex randomness scalar.
 * @returns The 66-byte hex ciphertext (C1 || C2).
 * @throws If inputs are malformed or the WASM call fails.
 */
export async function encryptAmount(
  amount: bigint,
  publicKey: string,
  blindingFactor: string,
): Promise<string> {
  assertUint64(amount, 'amount')
  const pub = hexToBytes(publicKey, 'publicKey', PUBKEY_SIZE)
  const blinding = hexToBytes(
    blindingFactor,
    'blindingFactor',
    BLINDING_FACTOR_SIZE,
  )
  return withModule((mod, marshaller) => {
    const pubPtr = marshaller.allocBytes(pub)
    const blindingPtr = marshaller.allocBytes(blinding)
    // Wipe the transient JS copy; WASM scratch is zeroed on dispose().
    blinding.fill(0)
    const outPtr = marshaller.alloc(ELGAMAL_TOTAL_SIZE)
    if (mod._mpt_encrypt_amount(amount, pubPtr, blindingPtr, outPtr) !== 0) {
      throw new Error('mpt_encrypt_amount failed')
    }
    return bytesToHex(marshaller.readBytes(outPtr, ELGAMAL_TOTAL_SIZE))
  })
}

/**
 * Compute a Pedersen commitment `amount*G + blindingFactor*H`.
 *
 * @param amount - The integer amount to commit to.
 * @param blindingFactor - The 32-byte hex blinding scalar (rho).
 * @returns The 33-byte hex commitment point.
 * @throws If inputs are malformed or the WASM call fails.
 */
export async function getPedersenCommitment(
  amount: bigint,
  blindingFactor: string,
): Promise<string> {
  assertUint64(amount, 'amount')
  const blinding = hexToBytes(
    blindingFactor,
    'blindingFactor',
    BLINDING_FACTOR_SIZE,
  )
  return withModule((mod, marshaller) => {
    const blindingPtr = marshaller.allocBytes(blinding)
    // Wipe the transient JS copy; WASM scratch is zeroed on dispose().
    blinding.fill(0)
    const outPtr = marshaller.alloc(PEDERSEN_COMMIT_SIZE)
    if (mod._mpt_get_pedersen_commitment(amount, blindingPtr, outPtr) !== 0) {
      throw new Error('mpt_get_pedersen_commitment failed')
    }
    return bytesToHex(marshaller.readBytes(outPtr, PEDERSEN_COMMIT_SIZE))
  })
}
