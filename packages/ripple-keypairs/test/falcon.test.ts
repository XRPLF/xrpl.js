import { falcon512 } from '@noble/post-quantum/falcon.js'
import { bytesToHex, hexToBytes } from '@xrplf/isomorphic/utils'

import vector from './fixtures/falcon.json'
import {
  deriveAddress,
  deriveKeypair,
  generateSeed,
  sign,
  verify,
} from '../src'
import { getAlgorithmFromKey } from '../src/utils/getAlgorithmFromKey'

// The vector is from PQClean falcon-padded-512 clean (liboqs 0.16.0): its
// crypto_sign_keypair fed seed48 = SHAKE256("XRPL Falcon-512 key" || seedHex)
// to 48 bytes, and its crypto_sign_signature over the signing data of a
// Payment. The address and seed are computed apart from xrpl.js.
describe('falcon', () => {
  it('generateSeed encodes the entropy as a family seed', () => {
    expect(
      generateSeed({
        entropy: hexToBytes(vector.seedHex),
        algorithm: 'falcon',
      }),
    ).toEqual(vector.seed)
  })

  it('deriveKeypair derives the public key PQClean derives from seed48', () => {
    const keypair = deriveKeypair(vector.seed, { algorithm: 'falcon' })
    expect(keypair.publicKey).toEqual(vector.publicKey)
    expect(keypair.privateKey.length).toBe(1281 * 2)
  })

  it('deriveAddress gives RIPEMD160(SHA256(public key)) as the account', () => {
    expect(deriveAddress(vector.publicKey)).toEqual(vector.address)
  })

  it('verify accepts the signature PQClean made over the signing data', () => {
    expect(verify(vector.signingData, vector.signature, vector.publicKey)).toBe(
      true,
    )
  })

  it('verify refuses the PQClean signature over other data', () => {
    const data = hexToBytes(vector.signingData)
    data[data.length - 1] = (data[data.length - 1] + 1) % 256
    const otherData = bytesToHex(data)
    expect(verify(otherData, vector.signature, vector.publicKey)).toBe(false)
  })

  it('verify refuses a compressed signature of the same key and data', () => {
    const { privateKey } = deriveKeypair(vector.seed, { algorithm: 'falcon' })
    const data = hexToBytes(vector.signingData)
    const compressed = falcon512.sign(data, hexToBytes(privateKey))
    expect(compressed.length).not.toBe(666)
    expect(
      falcon512.verify(compressed, data, hexToBytes(vector.publicKey)),
    ).toBe(true)
    expect(
      verify(vector.signingData, bytesToHex(compressed), vector.publicKey),
    ).toBe(false)
  })

  it('verify refuses a signature one byte longer or shorter than 666', () => {
    expect(
      verify(vector.signingData, `${vector.signature}00`, vector.publicKey),
    ).toBe(false)
    expect(
      verify(
        vector.signingData,
        vector.signature.slice(0, -2),
        vector.publicKey,
      ),
    ).toBe(false)
  })

  it('sign makes a 666-byte signature over the signing data that verifies', () => {
    const { privateKey } = deriveKeypair(vector.seed, { algorithm: 'falcon' })
    const signature = sign(vector.signingData, privateKey)
    expect(signature.length).toBe(666 * 2)
    expect(verify(vector.signingData, signature, vector.publicKey)).toBe(true)
  })

  // In Node, @xrplf/isomorphic draws randomness from the crypto module, so
  // signing must not need the Web Crypto global. A browser has only that global.
  const itInNode = typeof window === 'undefined' ? it : xit
  itInNode('sign takes its randomness from @xrplf/isomorphic', () => {
    const { privateKey } = deriveKeypair(vector.seed, { algorithm: 'falcon' })
    const webCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
    Object.defineProperty(globalThis, 'crypto', {
      value: undefined,
      configurable: true,
    })
    let signature: string
    try {
      signature = sign(vector.signingData, privateKey)
    } finally {
      if (webCrypto) {
        Object.defineProperty(globalThis, 'crypto', webCrypto)
      }
    }
    expect(verify(vector.signingData, signature, vector.publicKey)).toBe(true)
  })

  it('getAlgorithmFromKey maps Falcon keys by first byte and length', () => {
    const { privateKey } = deriveKeypair(vector.seed, { algorithm: 'falcon' })
    expect(getAlgorithmFromKey(privateKey, 'private')).toEqual('falcon')
    expect(getAlgorithmFromKey(vector.publicKey, 'public')).toEqual('falcon')
  })
})
