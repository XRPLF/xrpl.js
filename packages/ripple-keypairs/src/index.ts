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
import shrincs from './signing-schemes/shrincs'

const SEED_ENTROPY_LENGTH_BYTES = 16
const VALID_ALGORITHMS: Algorithm[] = ['ecdsa-secp256k1', 'ed25519', 'shrincs']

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
  const schemes = { 'ecdsa-secp256k1': secp256k1, ed25519, shrincs }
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
  // xrpld encodes a SHRINCS seed as a family seed, like secp256k1
  const type =
    options.algorithm === 'ecdsa-secp256k1' || options.algorithm === 'shrincs'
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
  const algorithm: Algorithm =
    proposedAlgorithm === 'ed25519' || proposedAlgorithm === 'shrincs'
      ? proposedAlgorithm
      : 'ecdsa-secp256k1'
  const scheme = getSigningScheme(algorithm)
  const keypair = scheme.deriveKeypair(decoded.bytes, options)
  // A stateful check signature would use up a counter, and a stateless one
  // takes about 0.6 s, so the SHRINCS keys skip this check
  if (algorithm === 'shrincs') {
    return keypair
  }
  const messageToVerify = Sha512.half('This test message should verify.')
  const signature = scheme.sign(messageToVerify, keypair.privateKey)
  /* istanbul ignore if */
  if (!scheme.verify(messageToVerify, signature, keypair.publicKey)) {
    throw new Error('derived keypair did not generate verifiable signature')
  }
  return keypair
}

/**
 * Signs a message.
 *
 * @param messageHex - The message, as hex.
 * @param privateKey - The private key, as hex.
 * @param options - Options for a SHRINCS key.
 * @param options.counter - The SHRINCS stateful counter to sign with. Without it,
 *                          a SHRINCS key signs on the stateless path. Never pass a
 *                          counter that the key has signed with before.
 * @returns The signature, as hex.
 * @throws When a counter is given for a key that is not SHRINCS.
 */
function sign(
  messageHex: HexString,
  privateKey: HexString,
  options: { counter?: number } = {},
): HexString {
  const algorithm = getAlgorithmFromPrivateKey(privateKey)
  assert.ok(
    options.counter === undefined || algorithm === 'shrincs',
    'only a SHRINCS key signs with a counter',
  )
  return getSigningScheme(algorithm).sign(
    hexToBytes(messageHex),
    privateKey,
    options.counter,
  )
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
  return deriveAddressFromBytes(hexToBytes(publicKey))
}

function deriveNodeAddress(publicKey: string): string {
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
  getAlgorithmFromPrivateKey,
  type Algorithm,
}
