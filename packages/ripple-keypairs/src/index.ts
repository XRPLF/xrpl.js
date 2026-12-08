import {
  decodeNodePublic,
  decodeSeed,
  encodeAccountID,
  encodeSeed,
} from 'ripple-address-codec'
import { ripemd160 } from '@xrplf/isomorphic/ripemd160'
import { sha256 } from '@xrplf/isomorphic/sha256'
import { hexToBytes, randomBytes } from '@xrplf/isomorphic/utils'

import { accountPublicFromPublicGenerator } from './signing-schemes/secp256k1/utils'
import Sha512 from './utils/Sha512'
import assert from './utils/assert'
import type { Algorithm, HexString, KeyPair, SigningScheme } from './types'
import {
  getAlgorithmFromPrivateKey,
  getAlgorithmFromPublicKey,
} from './utils/getAlgorithmFromKey'

import secp256k1 from './signing-schemes/secp256k1'
import ed25519 from './signing-schemes/ed25519'
import dilithium from './signing-schemes/dilithium'
import uov, {
  UOV_ACCOUNT_REFERENCE_BYTES,
  UOV_ACCOUNT_REFERENCE_PREFIX,
  UOV_KEY_FORM_BYTES,
  UOV_VALIDATOR_REFERENCE_BYTES,
  UOV_VALIDATOR_REFERENCE_PREFIX,
  deriveUovKeypair,
  isKeyForm,
  uovValidatorReference,
} from './signing-schemes/uov'
import falcon from './signing-schemes/falcon'
import sphincs from './signing-schemes/sphincs'

const SEED_ENTROPY_LENGTH_BYTES = 16
const VALID_ALGORITHMS: Algorithm[] = [
  'ecdsa-secp256k1',
  'ed25519',
  'dilithium',
  'uov',
  'falcon',
  'sphincs',
]
// xrpld encodes a seed of these algorithms as a family seed, like secp256k1
const FAMILY_SEED_ALGORITHMS: Algorithm[] = [
  'ecdsa-secp256k1',
  'dilithium',
  'uov',
  'falcon',
  'sphincs',
]

/**
 * Checks whether a value is a Uint8Array, including subclasses such as Buffer
 * and instances from another realm, which fail a plain `instanceof` check.
 *
 * @param value - The value to test.
 * @returns Whether the value is a Uint8Array.
 */
function isUint8Array(value: unknown): value is Uint8Array {
  return (
    value instanceof Uint8Array ||
    // The tag check alone would also admit other single-byte views, so
    // require the element size too.
    (ArrayBuffer.isView(value) &&
      'BYTES_PER_ELEMENT' in value &&
      value.BYTES_PER_ELEMENT === 1 &&
      Object.prototype.toString.call(value) === '[object Uint8Array]')
  )
}

function getSigningScheme(algorithm: Algorithm): SigningScheme {
  const schemes = {
    'ecdsa-secp256k1': secp256k1,
    ed25519,
    dilithium,
    uov,
    falcon,
    sphincs,
  }
  return schemes[algorithm]
}

function generateSeed(
  options: {
    entropy?: Uint8Array
    algorithm?: Algorithm
  } = {},
): string {
  assert.ok(
    !options.algorithm || VALID_ALGORITHMS.includes(options.algorithm),
    `Unsupported algorithm: ${options.algorithm}. Use one of: ${VALID_ALGORITHMS.join(', ')}`,
  )
  // Entropy is refused rather than resized: a seed holds exactly
  // SEED_ENTROPY_LENGTH_BYTES bytes, and trimming or padding to fit would
  // change which wallet the caller derives.
  // Only an omitted value means "generate randomness for me". Any other value,
  // including null, is validated rather than replaced with randomness.
  const supplied = options.entropy
  assert.ok(
    supplied === undefined || isUint8Array(supplied),
    'entropy must be a Uint8Array',
  )
  assert.ok(
    supplied === undefined || supplied.length === SEED_ENTROPY_LENGTH_BYTES,
    `entropy must be exactly ${SEED_ENTROPY_LENGTH_BYTES} bytes`,
  )
  const entropy = supplied ?? randomBytes(SEED_ENTROPY_LENGTH_BYTES)
  const type =
    options.algorithm && FAMILY_SEED_ALGORITHMS.includes(options.algorithm)
      ? 'secp256k1'
      : 'ed25519'
  return encodeSeed(entropy, type)
}

function deriveKeypair(
  seed: string,
  options?: {
    algorithm?: Algorithm
    validator?: boolean
    accountIndex?: number
  },
): KeyPair {
  const decoded = decodeSeed(seed)
  const proposedAlgorithm = options?.algorithm ?? decoded.type
  // A decoded secp256k1 seed's type is 'secp256k1', which is not an Algorithm
  const algorithm: Algorithm =
    VALID_ALGORITHMS.find((valid) => valid === proposedAlgorithm) ??
    'ecdsa-secp256k1'
  const scheme = getSigningScheme(algorithm)
  const keypair = scheme.deriveKeypair(decoded.bytes, options)
  // A SLH-DSA-SHA2-128s sign takes about 1.3 s, so the sphincs keys skip this check
  if (algorithm === 'sphincs') {
    return keypair
  }
  const messageToVerify = Sha512.half('This test message should verify.')
  const signature = scheme.sign(messageToVerify, keypair.privateKey)
  // A UOV public key is an account reference; its key form verifies
  const verifyingKey = keypair.keyForm ?? keypair.publicKey
  /* istanbul ignore if */
  if (!scheme.verify(messageToVerify, signature, verifyingKey)) {
    throw new Error('derived keypair did not generate verifiable signature')
  }
  return keypair
}

function sign(messageHex: HexString, privateKey: HexString): HexString {
  const algorithm = getAlgorithmFromPrivateKey(privateKey)
  return getSigningScheme(algorithm).sign(hexToBytes(messageHex), privateKey)
}

function verify(
  messageHex: HexString,
  signature: HexString,
  publicKey: HexString,
): boolean {
  const algorithm = getAlgorithmFromPublicKey(publicKey)
  return getSigningScheme(algorithm).verify(
    hexToBytes(messageHex),
    signature,
    publicKey,
  )
}

function computePublicKeyHash(publicKeyBytes: Uint8Array): Uint8Array {
  return ripemd160(sha256(publicKeyBytes))
}

function deriveAddressFromBytes(publicKeyBytes: Uint8Array): string {
  return encodeAccountID(computePublicKeyHash(publicKeyBytes))
}

function deriveAddress(publicKey: string): string {
  const bytes = hexToBytes(publicKey)
  // The AccountID of a UOV account reference is its key id
  if (
    bytes.length === UOV_ACCOUNT_REFERENCE_BYTES &&
    bytes[0] === UOV_ACCOUNT_REFERENCE_PREFIX
  ) {
    return encodeAccountID(bytes.subarray(1))
  }
  // A UOV validator reference names a validator key, not an account
  assert.ok(
    bytes.length !== UOV_VALIDATOR_REFERENCE_BYTES ||
      bytes[0] !== UOV_VALIDATOR_REFERENCE_PREFIX,
    'a UOV validator reference has no account address',
  )
  return deriveAddressFromBytes(bytes)
}

/**
 * Derives an address from a node public key. The two kinds of key give two
 * different kinds of value:
 *
 * - A classical node public key (Base58) is read as a secp256k1 public
 *   generator. The result is the address of the account public key derived
 *   from that generator (accountPublicFromPublicGenerator), as before.
 * - A UOV validator key (hex key form, or the hex 33-byte 0xF2 validator
 *   reference) gives xrpld's NodeID of the validator: calcNodeID of the
 *   reference, RIPEMD-160 of SHA-256 of the reference, encoded as an address.
 *   It is not the address of an account, and no generator is involved.
 *
 * @param publicKey - A Base58 node public key, a hex UOV key form, or a hex
 * UOV validator reference.
 * @returns The derived address, as described above.
 * @throws When a 46,593-byte key is not a UOV key form, or the key is not a
 * valid node public key.
 */
function deriveNodeAddress(publicKey: string): string {
  // A UOV validator key has no Base58 form: it comes as the hex key form or
  // its 33-byte validator reference. Its node ID is xrpld's calcNodeID of the
  // reference: RIPEMD-160 of SHA-256 of the reference.
  if (publicKey.length === UOV_KEY_FORM_BYTES * 2) {
    assert.ok(
      isKeyForm(hexToBytes(publicKey)),
      'node public key must be a UOV key form',
    )
    return deriveAddressFromBytes(hexToBytes(uovValidatorReference(publicKey)))
  }
  if (publicKey.length === UOV_VALIDATOR_REFERENCE_BYTES * 2) {
    const reference = hexToBytes(publicKey)
    if (reference[0] === UOV_VALIDATOR_REFERENCE_PREFIX) {
      return deriveAddressFromBytes(reference)
    }
  }
  const generatorBytes = decodeNodePublic(publicKey)
  const accountPublicBytes = accountPublicFromPublicGenerator(generatorBytes)
  return deriveAddressFromBytes(accountPublicBytes)
}

export {
  generateSeed,
  deriveKeypair,
  sign,
  verify,
  deriveAddress,
  deriveNodeAddress,
  decodeSeed,
  deriveUovKeypair,
  uovValidatorReference,
  type Algorithm,
}
