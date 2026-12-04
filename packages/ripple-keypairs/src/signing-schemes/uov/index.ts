import { ripemd160 } from '@xrplf/isomorphic/ripemd160'
import { sha256 } from '@xrplf/isomorphic/sha256'
import { bytesToHex, hexToBytes, randomBytes } from '@xrplf/isomorphic/utils'

import type { HexString, KeyPair, SigningScheme } from '../../types'
import assert from '../../utils/assert'
import Sha512 from '../../utils/Sha512'

import * as ov from './ov'

// xrpld's UOV forms (XLS quantum-uov 3.3): the key form 0xF0 || type || key,
// the account reference 0xF1 || key id and the validator reference
// 0xF2 || key hash. The type byte 0x01 is OV-Ip with a compressed public key.
const UOV_KEY_FORM_PREFIX = 0xf0
export const UOV_ACCOUNT_REFERENCE_PREFIX = 0xf1
export const UOV_VALIDATOR_REFERENCE_PREFIX = 0xf2
const UOV_TYPE_OV_IP = 0x01
export const UOV_KEY_FORM_BYTES = 2 + ov.PUBLIC_KEY_BYTES
export const UOV_ACCOUNT_REFERENCE_BYTES = 21
export const UOV_VALIDATOR_REFERENCE_BYTES = 33
// A UOV private key here is 0xF0 || type || the 32-byte seed.
export const UOV_PRIVATE_KEY_BYTES = 2 + ov.SEED_BYTES

export function isKeyForm(key: Uint8Array): boolean {
  return (
    key.length === UOV_KEY_FORM_BYTES &&
    key[0] === UOV_KEY_FORM_PREFIX &&
    key[1] === UOV_TYPE_OV_IP
  )
}

/**
 * Makes the UOV keys of a 32-byte seed, as xrpld does for a UOV seed.
 *
 * @param seed - The 32-byte secret seed.
 * @returns The private key (0xF0 || 0x01 || seed), the public key used to sign
 * (the 21-byte account reference) and the 46,593-byte key form a PQKeySet
 * publishes.
 */
export function deriveUovKeypair(seed: Uint8Array): Required<KeyPair> {
  assert.ok(
    seed.length === ov.SEED_BYTES,
    `seed must be ${ov.SEED_BYTES} bytes`,
  )
  const keyForm = new Uint8Array(UOV_KEY_FORM_BYTES)
  keyForm[0] = UOV_KEY_FORM_PREFIX
  keyForm[1] = UOV_TYPE_OV_IP
  keyForm.set(ov.publicKeyFromSeed(seed), 2)
  const accountReference = new Uint8Array(UOV_ACCOUNT_REFERENCE_BYTES)
  accountReference[0] = UOV_ACCOUNT_REFERENCE_PREFIX
  accountReference.set(ripemd160(sha256(keyForm)), 1)
  return {
    privateKey:
      bytesToHex([UOV_KEY_FORM_PREFIX, UOV_TYPE_OV_IP]) + bytesToHex(seed),
    publicKey: bytesToHex(accountReference),
    keyForm: bytesToHex(keyForm),
  }
}

/**
 * The 33-byte validator reference of a UOV key form: 0xF2 || SHA-512-half of
 * the key form.
 *
 * @param keyForm - The 46,593-byte key form.
 * @returns The validator reference.
 */
export function uovValidatorReference(keyForm: HexString): HexString {
  const bytes = hexToBytes(keyForm)
  assert.ok(isKeyForm(bytes), 'key must be a UOV key form')
  return (
    bytesToHex([UOV_VALIDATOR_REFERENCE_PREFIX]) +
    bytesToHex(Sha512.half(bytes))
  )
}

function seedOfPrivateKey(privateKey: HexString): Uint8Array {
  const bytes = hexToBytes(privateKey)
  assert.ok(
    bytes.length === UOV_PRIVATE_KEY_BYTES &&
      bytes[0] === UOV_KEY_FORM_PREFIX &&
      bytes[1] === UOV_TYPE_OV_IP,
    `private key must be ${UOV_PRIVATE_KEY_BYTES} bytes: 0xF0, 0x01 and the seed`,
  )
  return bytes.subarray(2)
}

/**
 * Signs with a UOV private key and a given salt; `uov.sign` draws the salt at
 * random.
 *
 * @param message - The message.
 * @param privateKey - The private key (0xF0 || 0x01 || seed).
 * @param salt - The 16-byte salt.
 * @returns The 135-byte signature.
 */
export function signWithSalt(
  message: Uint8Array,
  privateKey: HexString,
  salt: Uint8Array,
): HexString {
  return bytesToHex(ov.sign(seedOfPrivateKey(privateKey), message, salt))
}

// UOV OV-Ip pkc as xrpld's KeyType::UOV; the 32-byte seed is SHA-512-half of
// the 16-byte seed entropy (XLS quantum-uov 3.4). Signing gives the account
// reference as the public key; only the key form verifies.
const uov: SigningScheme = {
  deriveKeypair(entropy: Uint8Array): KeyPair {
    return deriveUovKeypair(Sha512.half(entropy))
  },

  sign(message: Uint8Array, privateKey: HexString): string {
    assert.ok(message instanceof Uint8Array, 'message must be array of octets')
    return signWithSalt(message, privateKey, randomBytes(ov.SALT_BYTES))
  },

  verify(
    message: Uint8Array,
    signature: HexString,
    publicKey: string,
  ): boolean {
    const key = hexToBytes(publicKey)
    // An account reference names a key the ledger holds; it cannot verify.
    assert.ok(isKeyForm(key), 'UOV verify needs the key form, not a reference')
    return ov.verify(key.subarray(2), message, hexToBytes(signature))
  },
}

export default uov
