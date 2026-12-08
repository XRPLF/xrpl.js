import { sha256 } from '@xrplf/isomorphic/sha256'
import { bytesToHex, hexToBytes, stringToHex } from '@xrplf/isomorphic/utils'

import vector from './fixtures/shrincs.json'
import { deriveKeypair, generateSeed, sign, verify } from '../src'
import {
  shrincsKeygen,
  shrincsSign,
  shrincsVerify,
} from '../src/signing-schemes/shrincs'
import { getAlgorithmFromKey } from '../src/utils/getAlgorithmFromKey'

// The CSVs are the BIP's test vectors, made by gen_test_vectors.py of
// SHRINCS/shrincs-bip at f6ec72bce4; their SHA-256 values are the BIP's
// test_vectors/*.csv.fp. publicKey and privateKey are what shrincs-rs
// 4bef57d3b9, built natively, derives from SHA-512("XRPL SHRINCS account" ||
// seedHex) with an unbalanced tree of depth 31, behind the 0xF7 header of
// shrincs-drill decision 5. xrpld's wallet_propose replaces shrincs-rs as the
// source of publicKey once XRPLF/rippled xrplf/shrincs has it.

// One stateless sign in the WASM module takes about 0.6 s in Node
const SIGN_TIMEOUT_MS = 30000
const STATELESS_INDICATOR = 0xff
const MESSAGE = 'AB'.repeat(40)

function rows(csv: string): string[][] {
  return csv
    .split('\r\n')
    .slice(1)
    .filter((line) => line !== '')
    .map((line) => line.split(','))
}

const keygenRows = rows(vector.bipKeygenCsv)
const signatureRows = rows(vector.bipSignaturesCsv)

describe('shrincs', () => {
  it('the fixture holds the BIP vector CSVs', () => {
    expect(
      bytesToHex(sha256(hexToBytes(stringToHex(vector.bipKeygenCsv)))),
    ).toEqual(vector.bipKeygenCsvSha256.toUpperCase())
    expect(
      bytesToHex(sha256(hexToBytes(stringToHex(vector.bipSignaturesCsv)))),
    ).toEqual(vector.bipSignaturesCsvSha256.toUpperCase())
  })

  keygenRows.forEach(([seed, structure, seckey, pubkey]) => {
    it(`keygen gives the BIP keys of structure ${structure}`, () => {
      const keys = shrincsKeygen(hexToBytes(seed), hexToBytes(structure))
      expect(bytesToHex(keys.secretKey)).toEqual(seckey.toUpperCase())
      expect(bytesToHex(keys.publicKey)).toEqual(pubkey.toUpperCase())
    })
  })

  signatureRows.forEach(([seckey, pubkey, message, , , counter, signature]) => {
    it(
      `sign gives the BIP signature of counter ${counter || 'none'} and verify accepts it`,
      () => {
        const got = shrincsSign(
          hexToBytes(message),
          hexToBytes(seckey),
          counter === '' ? undefined : Number(counter),
        )
        expect(bytesToHex(got)).toEqual(signature.toUpperCase())
        expect(
          shrincsVerify(
            hexToBytes(message),
            hexToBytes(signature),
            hexToBytes(pubkey),
          ),
        ).toBe(true)
      },
      SIGN_TIMEOUT_MS,
    )
  })

  // Row 1 is stateful (counter 0) and row 4 stateless
  ;[0, 3].forEach((index) => {
    it(`verify refuses BIP signature row ${index + 1} over other data`, () => {
      const [, pubkey, message, , , , signature] = signatureRows[index]
      expect(
        shrincsVerify(
          hexToBytes(`${message}00`),
          hexToBytes(signature),
          hexToBytes(pubkey),
        ),
      ).toBe(false)
    })
  })

  it('generateSeed encodes the entropy as a family seed', () => {
    expect(
      generateSeed({
        entropy: hexToBytes(vector.seedHex),
        algorithm: 'shrincs',
      }),
    ).toEqual(vector.seed)
  })

  it('deriveKeypair derives the keys shrincs-rs derives from the seed', () => {
    const keypair = deriveKeypair(vector.seed, { algorithm: 'shrincs' })
    expect(keypair.publicKey).toEqual(vector.publicKey)
    expect(keypair.privateKey).toEqual(vector.privateKey)
  })

  it(
    'sign without a counter signs the SHA-512Half of the message stateless',
    () => {
      const signature = sign(MESSAGE, vector.privateKey)
      const bytes = hexToBytes(signature)
      expect(bytes.length).toBe(5777)
      expect(bytes[0]).toBe(STATELESS_INDICATOR)
      expect(signature).toEqual(
        bytesToHex(
          shrincsSign(
            hexToBytes(vector.messageSha512Half),
            hexToBytes(vector.privateKey.slice(2)),
          ),
        ),
      )
      expect(verify(MESSAGE, signature, vector.publicKey)).toBe(true)
    },
    SIGN_TIMEOUT_MS,
  )

  it('sign with counter 0 signs the SHA-512Half of the message stateful', () => {
    const signature = sign(MESSAGE, vector.privateKey, { counter: 0 })
    expect(hexToBytes(signature).length).toBe(548)
    expect(
      shrincsVerify(
        hexToBytes(vector.messageSha512Half),
        hexToBytes(signature),
        hexToBytes(vector.publicKey.slice(2)),
      ),
    ).toBe(true)
    expect(verify(MESSAGE, signature, vector.publicKey)).toBe(true)
  })

  it('sign refuses a counter of 2^32, which the module would wrap to 0', () => {
    expect(() =>
      sign(MESSAGE, vector.privateKey, { counter: 4294967296 }),
    ).toThrow(new Error('counter must be an integer from 0 to 4294967295'))
  })

  it('sign refuses a counter for a key that is not SHRINCS', () => {
    const { privateKey } = deriveKeypair(vector.seed)
    expect(() => sign(MESSAGE, privateKey, { counter: 0 })).toThrow(
      new Error('only a SHRINCS key signs with a counter'),
    )
  })

  it('getAlgorithmFromKey maps SHRINCS keys by first byte and length', () => {
    expect(getAlgorithmFromKey(vector.privateKey, 'private')).toEqual('shrincs')
    expect(getAlgorithmFromKey(vector.publicKey, 'public')).toEqual('shrincs')
  })
})
