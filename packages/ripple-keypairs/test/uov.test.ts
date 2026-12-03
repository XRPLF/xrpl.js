import { encodeAccountID } from 'ripple-address-codec'
import { sha256 } from '@xrplf/isomorphic/sha256'
import { bytesToHex, hexToBytes } from '@xrplf/isomorphic/utils'

import vectors from './fixtures/uov.json'
import { ripemd160 } from '@xrplf/isomorphic/ripemd160'
import {
  decodeSeed,
  deriveAddress,
  deriveKeypair,
  deriveNodeAddress,
  deriveUovKeypair,
  generateSeed,
  sign,
  uovValidatorReference,
  verify,
} from '../src'
import Sha512 from '../src/utils/Sha512'
import { signWithSalt } from '../src/signing-schemes/uov'
import { getMulTable, gfMul } from '../src/signing-schemes/uov/ov'
import { getAlgorithmFromKey } from '../src/utils/getAlgorithmFromKey'

// The vectors are pqov fac2ec1 OV(256,119,45)-pkc output, written by xrpld's
// harness gen_uov_vectors (quantum-signatures/data/uov-vectors.json).
// The node ID of each vector's validator_reference: RIPEMD-160 of SHA-256 of
// the 33-byte reference, as xrpld's calcNodeID, computed with node:crypto.
const NODE_IDS = [
  'rhd1yykoCAUvydaGtLRuKDjn7bYgXppqZh',
  'rJFtzUUQwMU7DUAadQ2Rn7QRh5a5TVvHhk',
  'rP5C4hbTVkLgBtxMz7sQHgjo9orKkR2SMY',
]

describe('uov', () => {
  const keys = vectors.vectors.map((vector) =>
    deriveUovKeypair(hexToBytes(vector.seed)),
  )

  vectors.vectors.forEach((vector, index) => {
    describe(`vector ${index}`, () => {
      it('makes the key form, key id and references of the seed', () => {
        const { keyForm, publicKey } = keys[index]
        expect(keyForm.length).toBe(vectors.key_form_bytes * 2)
        expect(bytesToHex(sha256(hexToBytes(keyForm)))).toEqual(
          vector.key_form_sha256,
        )
        expect(publicKey).toEqual(vector.account_reference)
        expect(publicKey.slice(2)).toEqual(vector.key_id)
        expect(uovValidatorReference(keyForm)).toEqual(
          vector.validator_reference,
        )
        expect(uovValidatorReference(keyForm).slice(2)).toEqual(vector.key_hash)
      })

      it('deriveNodeAddress gives the node ID of the validator reference', () => {
        expect(deriveNodeAddress(vector.validator_reference)).toEqual(
          NODE_IDS[index],
        )
        expect(deriveNodeAddress(keys[index].keyForm)).toEqual(NODE_IDS[index])
      })

      it('signs the message with the salt as pqov', () => {
        const signature = signWithSalt(
          hexToBytes(vector.message),
          keys[index].privateKey,
          hexToBytes(vector.salt),
        )
        expect(signature).toEqual(vector.signature)
      })

      it('verifies the vector signature with the key form', () => {
        expect(
          verify(vector.message, vector.signature, keys[index].keyForm),
        ).toBe(true)
      })

      it('refuses a tampered signature', () => {
        const signature = hexToBytes(vector.signature)
        signature[0] = (signature[0] + 1) % 256
        expect(
          verify(vector.message, bytesToHex(signature), keys[index].keyForm),
        ).toBe(false)
      })
    })
  })

  const [first] = vectors.vectors
  const firstKeys = keys[0]

  it('refuses a tampered salt, message or key', () => {
    const salted = hexToBytes(first.signature)
    salted[salted.length - 1] = (salted[salted.length - 1] + 1) % 256
    expect(verify(first.message, bytesToHex(salted), firstKeys.keyForm)).toBe(
      false,
    )
    const message = hexToBytes(first.message)
    message[0] = (message[0] + 1) % 256
    expect(
      verify(bytesToHex(message), first.signature, firstKeys.keyForm),
    ).toBe(false)
    expect(verify(first.message, first.signature, keys[1].keyForm)).toBe(false)
  })

  it('refuses a signature of the wrong length', () => {
    expect(
      verify(first.message, first.signature.slice(0, -2), firstKeys.keyForm),
    ).toBe(false)
  })

  it('cannot verify with an account reference', () => {
    expect(() =>
      verify(first.message, first.signature, firstKeys.publicKey),
    ).toThrow(new Error('UOV verify needs the key form, not a reference'))
  })

  it('sign draws a salt and makes a signature that verifies', () => {
    const signature = sign(first.message, firstKeys.privateKey)
    expect(signature.length).toBe(vectors.signature_bytes * 2)
    expect(verify(first.message, signature, firstKeys.keyForm)).toBe(true)
  })

  it('deriveAddress gives the key id of the account reference and key form', () => {
    const address = encodeAccountID(hexToBytes(first.key_id))
    expect(deriveAddress(firstKeys.publicKey)).toEqual(address)
    expect(deriveAddress(firstKeys.keyForm)).toEqual(address)
  })

  it('deriveAddress refuses a validator reference', () => {
    expect(() => deriveAddress(first.validator_reference)).toThrow(
      new Error('a UOV validator reference has no account address'),
    )
  })

  it('derives the 32-byte seed of a family seed as SHA-512-half', () => {
    const seed = generateSeed({
      entropy: hexToBytes('3750DC60F4C45AFA7FC2A5E7031318E8'),
      algorithm: 'uov',
    })
    expect(decodeSeed(seed).type).toEqual('secp256k1')
    const keypair = deriveKeypair(seed, { algorithm: 'uov' })
    expect(keypair).toEqual(
      deriveUovKeypair(Sha512.half(decodeSeed(seed).bytes)),
    )
  })

  it('the arithmetic multiply equals the table multiply for every pair', () => {
    const table = getMulTable()
    let mismatches = 0
    for (let pair = 0; pair < 256 * 256; pair++) {
      if (gfMul(Math.floor(pair / 256), pair % 256) !== table[pair]) {
        mismatches += 1
      }
    }
    expect(mismatches).toBe(0)
  })

  it('deriveNodeAddress hashes the validator reference, not the key form', () => {
    expect(deriveNodeAddress(firstKeys.keyForm)).toEqual(
      encodeAccountID(ripemd160(sha256(hexToBytes(first.validator_reference)))),
    )
    expect(deriveNodeAddress(firstKeys.keyForm)).not.toEqual(
      encodeAccountID(ripemd160(sha256(hexToBytes(firstKeys.keyForm)))),
    )
  })

  it('deriveNodeAddress refuses a 46,593-byte key that is not a key form', () => {
    const notKeyForm = `00${firstKeys.keyForm.slice(2)}`
    expect(() => deriveNodeAddress(notKeyForm)).toThrow(
      new Error('node public key must be a UOV key form'),
    )
  })

  it('getAlgorithmFromKey maps the UOV private key, key form and reference', () => {
    expect(getAlgorithmFromKey(firstKeys.privateKey, 'private')).toEqual('uov')
    expect(getAlgorithmFromKey(firstKeys.keyForm, 'public')).toEqual('uov')
    expect(getAlgorithmFromKey(firstKeys.publicKey, 'public')).toEqual('uov')
    expect(getAlgorithmFromKey(first.validator_reference, 'public')).toEqual(
      'uov',
    )
  })
})
