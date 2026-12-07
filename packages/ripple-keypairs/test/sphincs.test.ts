import { slh_dsa_sha2_128s as slhDsa } from '@noble/post-quantum/slh-dsa.js'
import { sha512 } from '@xrplf/isomorphic/sha512'
import { bytesToHex, hexToBytes } from '@xrplf/isomorphic/utils'

import vector from './fixtures/sphincs.json'
import {
  deriveAddress,
  deriveKeypair,
  generateSeed,
  sign,
  verify,
} from '../src'
import sphincsScheme from '../src/signing-schemes/sphincs'
import { getAlgorithmFromKey } from '../src/utils/getAlgorithmFromKey'

// The vector is from slhdsa-c (liboqs 0.16.0), the code xrpld compiles: its
// slh_keygen_internal fed seed48 = SHAKE256("XRPL SLH-DSA-SHA2-128s key" ||
// seedHex) to 48 bytes, and its slh_sign (pure, empty context) signed the
// signing data of a Payment. The cross values are the SHA-512Half of the
// 33-byte public key and of slh_sign over crossMessage with addrnd
// crossAddrnd, the values xrpld's SphincsTest pins. The address and seed are
// computed apart from xrpl.js.

// One SLH-DSA-SHA2-128s sign in @noble/post-quantum takes about 1.3 s
const SIGN_TIMEOUT_MS = 30000

function sha512Half(hex: string): string {
  return bytesToHex(sha512(hexToBytes(hex)).slice(0, 32))
}

describe('sphincs', () => {
  it('generateSeed encodes the entropy as a family seed', () => {
    expect(
      generateSeed({
        entropy: hexToBytes(vector.seedHex),
        algorithm: 'sphincs',
      }),
    ).toEqual(vector.seed)
  })

  it(
    'deriveKeypair derives the keys slhdsa-c derives from seed48',
    () => {
      const keypair = deriveKeypair(vector.seed, { algorithm: 'sphincs' })
      expect(keypair.publicKey).toEqual(vector.publicKey)
      expect(keypair.privateKey).toEqual(vector.privateKey)
    },
    SIGN_TIMEOUT_MS,
  )

  it('deriveKeypair does not sign to check the sphincs keys', () => {
    const signSpy = jest.spyOn(sphincsScheme, 'sign')
    try {
      deriveKeypair(vector.seed, { algorithm: 'sphincs' })
      expect(signSpy).not.toHaveBeenCalled()
    } finally {
      signSpy.mockRestore()
    }
  })

  it('the public key has the SHA-512Half xrpld pins', () => {
    expect(sha512Half(vector.publicKey)).toEqual(vector.publicKeySha512Half)
  })

  it(
    'signs crossMessage with crossAddrnd to the signature xrpld pins',
    () => {
      const signature = slhDsa.sign(
        hexToBytes(vector.crossMessage),
        hexToBytes(vector.privateKey.slice(2)),
        { extraEntropy: hexToBytes(vector.crossAddrnd) },
      )
      expect(sha512Half(bytesToHex(signature))).toEqual(
        vector.crossSignatureSha512Half,
      )
    },
    SIGN_TIMEOUT_MS,
  )

  it('deriveAddress gives RIPEMD160(SHA256(public key)) as the account', () => {
    expect(deriveAddress(vector.publicKey)).toEqual(vector.address)
  })

  it('verify accepts the signature slhdsa-c made over the signing data', () => {
    expect(verify(vector.signingData, vector.signature, vector.publicKey)).toBe(
      true,
    )
  })

  it('verify refuses the slhdsa-c signature over other data', () => {
    const data = hexToBytes(vector.signingData)
    data[data.length - 1] = (data[data.length - 1] + 1) % 256
    const otherData = bytesToHex(data)
    expect(verify(otherData, vector.signature, vector.publicKey)).toBe(false)
  })

  // @noble/post-quantum refuses these lengths itself, so verify has no length check
  it('verify refuses a signature of 7857, 7855 or 0 bytes', () => {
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
    expect(verify(vector.signingData, '', vector.publicKey)).toBe(false)
  })

  it(
    'sign makes a 7856-byte signature over the signing data that verifies',
    () => {
      const signature = sign(vector.signingData, vector.privateKey)
      expect(signature.length).toBe(7856 * 2)
      expect(verify(vector.signingData, signature, vector.publicKey)).toBe(true)
    },
    SIGN_TIMEOUT_MS,
  )

  // In Node, @xrplf/isomorphic draws randomness from the crypto module, so
  // signing must not need the Web Crypto global. A browser has only that global.
  const itInNode = typeof window === 'undefined' ? it : xit
  itInNode(
    'sign takes its randomness from @xrplf/isomorphic',
    () => {
      const webCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto')
      Object.defineProperty(globalThis, 'crypto', {
        value: undefined,
        configurable: true,
      })
      let signature: string
      try {
        signature = sign(vector.signingData, vector.privateKey)
      } finally {
        if (webCrypto) {
          Object.defineProperty(globalThis, 'crypto', webCrypto)
        }
      }
      expect(verify(vector.signingData, signature, vector.publicKey)).toBe(true)
    },
    SIGN_TIMEOUT_MS,
  )

  it('getAlgorithmFromKey maps SPHINCS+ keys by first byte and length', () => {
    expect(getAlgorithmFromKey(vector.privateKey, 'private')).toEqual('sphincs')
    expect(getAlgorithmFromKey(vector.publicKey, 'public')).toEqual('sphincs')
  })
})
