import {
  DILITHIUM_PRIVATE_KEY_BYTES,
  DILITHIUM_PUBLIC_KEY_BYTES,
} from '../signing-schemes/dilithium'
import {
  UOV_ACCOUNT_REFERENCE_BYTES,
  UOV_KEY_FORM_BYTES,
  UOV_PRIVATE_KEY_BYTES,
  UOV_VALIDATOR_REFERENCE_BYTES,
} from '../signing-schemes/uov'
import {
  FALCON_PRIVATE_KEY_BYTES,
  FALCON_PUBLIC_KEY_BYTES,
} from '../signing-schemes/falcon'
import {
  SPHINCS_PRIVATE_KEY_BYTES,
  SPHINCS_PUBLIC_KEY_BYTES,
} from '../signing-schemes/sphincs'
import type { Algorithm, HexString, KeyType } from '../types'

enum Prefix {
  NONE = -1,
  ED25519 = 0xed,
  SECP256K1_PUB_X = 0x02,
  SECP256K1_PUB_X_ODD_Y = 0x03,
  SECP256K1_PUB_XY = 0x04,
  SECP256K1_PRIVATE = 0x00,
  UOV_KEY_FORM = 0xf0,
  UOV_ACCOUNT_REFERENCE = 0xf1,
  UOV_VALIDATOR_REFERENCE = 0xf2,
  // Falcon-512 key headers: 0x50 + logn (secret), 0x00 + logn (public), logn 9
  FALCON_PRIVATE = 0x59,
  FALCON_PUBLIC = 0x09,
  // xrpld's SLH-DSA-SHA2-128s key header, on the public and the secret key
  SPHINCS = 0xf5,
}

type CompositeKey = `${KeyType}_${Prefix}_${number}`

/**
 * | Curve     | Type        | Prefix | Length | Description                                           | Algorithm       |
 * |-----------|-------------|:------:|:------:|-------------------------------------------------------|----------------:|
 * | ed25519   | Private     |  0xED  |   33   | prefix + Uint256LE (0 < n < order )                   |         ed25519 |
 * | ed25519   | Public      |  0xED  |   33   | prefix + 32 y-bytes                                   |         ed25519 |
 * | secp256k1 | Public (1)  |  0x02  |   33   | prefix + 32 x-bytes                                   | ecdsa-secp256k1 |
 * | secp256k1 | Public (2)  |  0x03  |   33   | prefix + 32 x-bytes (y is odd)                        | ecdsa-secp256k1 |
 * | secp256k1 | Public (3)  |  0x04  |   65   | prefix + 32 x-bytes + 32 y-bytes                      | ecdsa-secp256k1 |
 * | secp256k1 | Private (1) |  None  |   32   | Uint256BE (0 < n < order)                             | ecdsa-secp256k1 |
 * | secp256k1 | Private (2) |  0x00  |   33   | prefix + Uint256BE (0 < n < order)                    | ecdsa-secp256k1 |
 * | ML-DSA-44 | Private     |  None  |  2560  | FIPS 204 packed secret key                            |       dilithium |
 * | ML-DSA-44 | Public      |  None  |  1312  | FIPS 204 packed public key                            |       dilithium |
 * | UOV       | Private     |  0xF0  |   34   | prefix + type 0x01 + 32-byte seed                     |             uov |
 * | UOV       | Public (1)  |  0xF0  | 46593  | key form: prefix + type 0x01 + compressed public key  |             uov |
 * | UOV       | Public (2)  |  0xF1  |   21   | account reference: prefix + key id (signs, no verify) |             uov |
 * | UOV       | Public (3)  |  0xF2  |   33   | validator reference: prefix + key hash (no verify)    |             uov |
 * | Falcon512 | Private     |  0x59  |  1281  | PQClean encoded secret key (f, g, F)                  |          falcon |
 * | Falcon512 | Public      |  0x09  |  897   | PQClean encoded public key (h)                        |          falcon |
 * | SLH-DSA   | Private     |  0xF5  |   65   | prefix + SK.seed + SK.prf + PK.seed + PK.root         |         sphincs |
 * | SLH-DSA   | Public      |  0xF5  |   33   | prefix + PK.seed + PK.root                            |         sphincs |
 *
 * Note: The 0x00 prefix for secpk256k1 Private (2) essentially 0 pads the number
 *       and the interpreted number is the same as 32 bytes.
 */
const KEY_TYPES: Record<CompositeKey, Algorithm> = {
  [`private_${Prefix.NONE}_32`]: 'ecdsa-secp256k1',
  [`private_${Prefix.SECP256K1_PRIVATE}_33`]: 'ecdsa-secp256k1',
  [`private_${Prefix.ED25519}_33`]: 'ed25519',
  [`public_${Prefix.ED25519}_33`]: 'ed25519',
  [`public_${Prefix.SECP256K1_PUB_X}_33`]: 'ecdsa-secp256k1',
  [`public_${Prefix.SECP256K1_PUB_X_ODD_Y}_33`]: 'ecdsa-secp256k1',
  [`public_${Prefix.SECP256K1_PUB_XY}_65`]: 'ecdsa-secp256k1',
  [`private_${Prefix.NONE}_${DILITHIUM_PRIVATE_KEY_BYTES}`]: 'dilithium',
  [`public_${Prefix.NONE}_${DILITHIUM_PUBLIC_KEY_BYTES}`]: 'dilithium',
  [`private_${Prefix.UOV_KEY_FORM}_${UOV_PRIVATE_KEY_BYTES}`]: 'uov',
  [`public_${Prefix.UOV_KEY_FORM}_${UOV_KEY_FORM_BYTES}`]: 'uov',
  [`public_${Prefix.UOV_ACCOUNT_REFERENCE}_${UOV_ACCOUNT_REFERENCE_BYTES}`]:
    'uov',
  [`public_${Prefix.UOV_VALIDATOR_REFERENCE}_${UOV_VALIDATOR_REFERENCE_BYTES}`]:
    'uov',
  [`private_${Prefix.FALCON_PRIVATE}_${FALCON_PRIVATE_KEY_BYTES}`]: 'falcon',
  [`public_${Prefix.FALCON_PUBLIC}_${FALCON_PUBLIC_KEY_BYTES}`]: 'falcon',
  [`private_${Prefix.SPHINCS}_${SPHINCS_PRIVATE_KEY_BYTES}`]: 'sphincs',
  [`public_${Prefix.SPHINCS}_${SPHINCS_PUBLIC_KEY_BYTES}`]: 'sphincs',
}

// Key lengths that carry no prefix byte
const UNPREFIXED_LENGTHS: Record<KeyType, number[]> = {
  private: [32, DILITHIUM_PRIVATE_KEY_BYTES],
  public: [DILITHIUM_PUBLIC_KEY_BYTES],
}

function getKeyInfo(key: HexString) {
  return {
    prefix: key.length < 2 ? Prefix.NONE : parseInt(key.slice(0, 2), 16),
    len: key.length / 2,
  }
}

function prefixRepr(prefix: Prefix): string {
  return prefix === Prefix.NONE
    ? 'None'
    : `0x${prefix.toString(16).padStart(2, '0')}`
}

function getValidFormatsTable(type: KeyType) {
  // No need overkill with renderTable method
  const padding = 2
  const colWidth = {
    algorithm: 'ecdsa-secp256k1'.length + padding,
    prefix: '0x00'.length + padding,
  }

  return Object.entries(KEY_TYPES)
    .filter(([key]) => key.startsWith(type))
    .map(([key, algorithm]) => {
      const [, prefix, length] = key.split('_')
      const paddedAlgo = algorithm.padEnd(colWidth.algorithm)
      const paddedPrefix = prefixRepr(Number(prefix)).padEnd(colWidth.prefix)
      return `${paddedAlgo} - Prefix: ${paddedPrefix} Length: ${length} bytes`
    })
    .join('\n')
}

function keyError({
  key,
  type,
  prefix,
  len,
}: {
  key: string
  type: KeyType
  prefix: number
  len: number
}) {
  const validFormats = getValidFormatsTable(type)
  const keyRepr = type === 'private' ? '[redacted]' : key
  const prefixRprMsg = type === 'private' ? '[redacted]' : prefixRepr(prefix)

  return `invalid_key:

Type: ${type}
Key: ${keyRepr}
Prefix: ${prefixRprMsg}
Length: ${len} bytes

Acceptable ${type} formats are:
${validFormats}
`
}

/**
 * Determines the algorithm associated with a given key (public/private).
 *
 * @param key - hexadecimal string representation of the key.
 * @param type - whether expected key is public or private
 * @returns Algorithm algorithm for signing/verifying
 * @throws Error when key is invalid
 */
export function getAlgorithmFromKey(key: HexString, type: KeyType): Algorithm {
  const { prefix, len } = getKeyInfo(key)
  const usedPrefix = UNPREFIXED_LENGTHS[type].includes(len)
    ? Prefix.NONE
    : prefix
  const algorithm = KEY_TYPES[`${type}_${usedPrefix}_${len}`]

  if (!algorithm) {
    throw new Error(keyError({ key, type, len, prefix: usedPrefix }))
  }
  return algorithm
}

export function getAlgorithmFromPublicKey(key: HexString): Algorithm {
  return getAlgorithmFromKey(key, 'public')
}

export function getAlgorithmFromPrivateKey(key: HexString): Algorithm {
  return getAlgorithmFromKey(key, 'private')
}
