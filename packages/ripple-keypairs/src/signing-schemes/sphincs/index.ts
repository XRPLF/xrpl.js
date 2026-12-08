import { shake256 } from '@noble/hashes/sha3.js'
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { slh_dsa_sha2_128s as slhDsa } from '@noble/post-quantum/slh-dsa.js'
import {
  bytesToHex,
  concat,
  hexToBytes,
  randomBytes,
} from '@xrplf/isomorphic/utils'

import type { HexString, SigningScheme } from '../../types'
import assert from '../../utils/assert'

const SPHINCS_PREFIX = 'F5'
// The 0xF5 header byte and the 32 or 64 FIPS 205 key bytes
export const SPHINCS_PRIVATE_KEY_BYTES = 65
export const SPHINCS_PUBLIC_KEY_BYTES = 33
const SPHINCS_KEYGEN_SEED_BYTES = 48
// SLH-DSA-SHA2-128s hedged signing takes n = 16 random bytes (opt_rand)
const SPHINCS_SIGN_ENTROPY_BYTES = 16
const SPHINCS_KEYGEN_DOMAIN = utf8ToBytes('XRPL SLH-DSA-SHA2-128s key')

// FIPS 205 SLH-DSA-SHA2-128s, pure, empty context, as xrpld's KeyType::Sphincs.
// The keygen seed is SHAKE256("XRPL SLH-DSA-SHA2-128s key" || seed entropy) to
// 48 bytes, split as SK.seed, SK.prf and PK.seed. Keys carry a 0xF5 header,
// which is dropped before @noble/post-quantum is called.
const sphincs: SigningScheme = {
  deriveKeypair(entropy: Uint8Array): {
    privateKey: string
    publicKey: string
  } {
    const keys = slhDsa.keygen(
      shake256(concat([SPHINCS_KEYGEN_DOMAIN, entropy]), {
        dkLen: SPHINCS_KEYGEN_SEED_BYTES,
      }),
    )
    return {
      privateKey: SPHINCS_PREFIX + bytesToHex(keys.secretKey),
      publicKey: SPHINCS_PREFIX + bytesToHex(keys.publicKey),
    }
  },

  sign(message: Uint8Array, privateKey: HexString): string {
    assert.ok(message instanceof Uint8Array, 'message must be array of octets')
    assert.ok(
      privateKey.length === SPHINCS_PRIVATE_KEY_BYTES * 2,
      `private key must be ${SPHINCS_PRIVATE_KEY_BYTES} bytes including prefix`,
    )
    // Without extraEntropy, @noble/post-quantum draws from globalThis.crypto;
    // pass it from @xrplf/isomorphic, the source of all other randomness here.
    return bytesToHex(
      slhDsa.sign(message, hexToBytes(privateKey.slice(2)), {
        extraEntropy: randomBytes(SPHINCS_SIGN_ENTROPY_BYTES),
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
      publicKey.length === SPHINCS_PUBLIC_KEY_BYTES * 2,
      `public key must be ${SPHINCS_PUBLIC_KEY_BYTES} bytes including prefix`,
    )
    return slhDsa.verify(
      hexToBytes(signature),
      message,
      hexToBytes(publicKey.slice(2)),
    )
  },
}

export default sphincs
