import { shake256 } from '@noble/hashes/sha3.js'
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { falcon512padded } from '@noble/post-quantum/falcon.js'
import {
  bytesToHex,
  concat,
  hexToBytes,
  randomBytes,
} from '@xrplf/isomorphic/utils'

import type { HexString, SigningScheme } from '../../types'
import assert from '../../utils/assert'

export const FALCON_PRIVATE_KEY_BYTES = 1281
export const FALCON_PUBLIC_KEY_BYTES = 897
const FALCON_SIGNATURE_BYTES = 666
const FALCON_KEYGEN_SEED_BYTES = 48
// Falcon signing seeds its sampler with 48 random bytes
const FALCON_SIGN_ENTROPY_BYTES = 48
const FALCON_KEYGEN_DOMAIN = utf8ToBytes('XRPL Falcon-512 key')

// Falcon-512 with padded signatures, as xrpld's KeyType::Falcon. The keygen
// seed is SHAKE256("XRPL Falcon-512 key" || seed entropy) to 48 bytes, the
// bytes PQClean's crypto_sign_keypair takes from randombytes.
const falcon: SigningScheme = {
  deriveKeypair(entropy: Uint8Array): {
    privateKey: string
    publicKey: string
  } {
    const keys = falcon512padded.keygen(
      shake256(concat([FALCON_KEYGEN_DOMAIN, entropy]), {
        dkLen: FALCON_KEYGEN_SEED_BYTES,
      }),
    )
    return {
      privateKey: bytesToHex(keys.secretKey),
      publicKey: bytesToHex(keys.publicKey),
    }
  },

  sign(message: Uint8Array, privateKey: HexString): string {
    assert.ok(message instanceof Uint8Array, 'message must be array of octets')
    assert.ok(
      privateKey.length === FALCON_PRIVATE_KEY_BYTES * 2,
      `private key must be ${FALCON_PRIVATE_KEY_BYTES} bytes`,
    )
    // Without extraEntropy, @noble/post-quantum draws from globalThis.crypto;
    // pass it from @xrplf/isomorphic, the source of all other randomness here.
    return bytesToHex(
      falcon512padded.sign(message, hexToBytes(privateKey), {
        extraEntropy: randomBytes(FALCON_SIGN_ENTROPY_BYTES),
      }),
    )
  },

  verify(
    message: Uint8Array,
    signature: HexString,
    publicKey: string,
  ): boolean {
    // Unlikely to be triggered as these are internal and guarded by getAlgorithmFromKey
    assert.ok(
      publicKey.length === FALCON_PUBLIC_KEY_BYTES * 2,
      `public key must be ${FALCON_PUBLIC_KEY_BYTES} bytes`,
    )
    // xrpld accepts only the padded form, so a compressed signature is refused
    if (signature.length !== FALCON_SIGNATURE_BYTES * 2) {
      return false
    }
    return falcon512padded.verify(
      hexToBytes(signature),
      message,
      hexToBytes(publicKey),
    )
  },
}

export default falcon
