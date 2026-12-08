import { sha512 } from '@xrplf/isomorphic/sha512'
import {
  bytesToHex,
  concat,
  hexToBytes,
  stringToHex,
} from '@xrplf/isomorphic/utils'

import type { HexString, SigningScheme } from '../../types'
import Sha512 from '../../utils/Sha512'
import assert from '../../utils/assert'

import SHRINCS_WASM_BASE64 from './wasm'

// xrpld's SHRINCS key header, on the public and the private key
const SHRINCS_PREFIX = 'F7'
// SHA-512 takes this tag before the seed entropy for an account key
const SHRINCS_ACCOUNT_ROLE_TAG = hexToBytes(stringToHex('XRPL SHRINCS account'))
// An account key is an unbalanced tree of depth 31: 32 stateful signatures
const SHRINCS_ACCOUNT_STRUCTURE = Uint8Array.from([0x00, 31])

const SEED_BYTES = 48
const SECRET_KEY_BYTES = 82
const PUBLIC_KEY_BYTES = 48
const MAX_SIGNATURE_BYTES = 5777
const MAX_COUNTER = 0xffffffff
export const SHRINCS_PRIVATE_KEY_BYTES = 1 + SECRET_KEY_BYTES
export const SHRINCS_PUBLIC_KEY_BYTES = 1 + PUBLIC_KEY_BYTES

/* eslint-disable max-params -- the C interface of shrincs-wasm/src/lib.rs */
interface ShrincsExports {
  memory: WebAssembly.Memory
  shrincs_alloc: (len: number) => number
  shrincs_free: (ptr: number, len: number) => void
  shrincs_keygen: (
    seed: number,
    structure: number,
    seckeyOut: number,
    pubkeyOut: number,
  ) => number
  shrincs_sign: (
    message: number,
    messageLen: number,
    seckey: number,
    // A Rust bool crosses the WebAssembly boundary as 0 or 1
    stateful: number,
    counter: number,
    sigOut: number,
  ) => number
  shrincs_verify: (
    message: number,
    messageLen: number,
    sig: number,
    sigLen: number,
    pubkey: number,
  ) => number
}
/* eslint-enable max-params */

let instance: ShrincsExports | undefined

// Compiled on first use, so code that never touches SHRINCS pays nothing
function shrincsWasm(): ShrincsExports {
  if (instance === undefined) {
    const bytes = Uint8Array.from(atob(SHRINCS_WASM_BASE64), (char) =>
      char.charCodeAt(0),
    )
    // The exports are the functions of shrincs-wasm/src/lib.rs
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- WebAssembly exports are untyped
    instance = new WebAssembly.Instance(new WebAssembly.Module(bytes), {})
      .exports as unknown as ShrincsExports
  }
  return instance
}

/**
 * Runs `call` with each input copied into module memory and one zeroed output
 * buffer per size, then frees them all.
 *
 * @param inputs - The byte strings to copy in.
 * @param outputSizes - The size of each output buffer.
 * @param call - The module call; gets the input and output addresses in order.
 * @returns What `call` returned and a copy of each output buffer.
 */
function withBuffers<T>(
  inputs: Uint8Array[],
  outputSizes: number[],
  call: (wasm: ShrincsExports, inputPtrs: number[], outputPtrs: number[]) => T,
): { result: T; outputs: Uint8Array[] } {
  const wasm = shrincsWasm()
  const buffers = [...inputs, ...outputSizes.map((len) => new Uint8Array(len))]
  const ptrs = buffers.map((bytes) => {
    const ptr = wasm.shrincs_alloc(bytes.length)
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes)
    return ptr
  })
  try {
    const result = call(
      wasm,
      ptrs.slice(0, inputs.length),
      ptrs.slice(inputs.length),
    )
    // memory.buffer is read after the call, which can grow the memory
    const outputs = outputSizes.map((len, i) =>
      new Uint8Array(wasm.memory.buffer, ptrs[inputs.length + i], len).slice(),
    )
    return { result, outputs }
  } finally {
    buffers.forEach((bytes, i) => wasm.shrincs_free(ptrs[i], bytes.length))
  }
}

/**
 * SHRINCS key generation (shrincs-bip f6ec72b) for a tree structure.
 *
 * @param seed - The 48-byte SHRINCS seed.
 * @param structure - The two structure bytes: shape (0 unbalanced, 1 balanced) and depth.
 * @returns The 82-byte secret key and the 48-byte public key, without headers.
 * @throws When SHRINCS does not define the structure.
 */
export function shrincsKeygen(
  seed: Uint8Array,
  structure: Uint8Array,
): { secretKey: Uint8Array; publicKey: Uint8Array } {
  const {
    result,
    outputs: [secretKey, publicKey],
  } = withBuffers(
    [seed, structure],
    [SECRET_KEY_BYTES, PUBLIC_KEY_BYTES],
    (wasm, [seedPtr, structurePtr], [secretKeyPtr, publicKeyPtr]) =>
      wasm.shrincs_keygen(seedPtr, structurePtr, secretKeyPtr, publicKeyPtr),
  )
  assert.ok(result === 0, 'SHRINCS keygen refused the tree structure')
  return { secretKey, publicKey }
}

/**
 * Signs with an empty context and no opt_rand, so the signature is
 * deterministic.
 *
 * @param message - The bytes to sign.
 * @param secretKey - The 82-byte secret key, without header.
 * @param counter - The stateful leaf to use; without it, the stateless path.
 *                  Never pass a counter that this key has signed with before.
 * @returns The signature: 548 to 4,619 bytes stateful, 5,777 bytes stateless.
 * @throws When the secret key names a structure SHRINCS does not define.
 */
export function shrincsSign(
  message: Uint8Array,
  secretKey: Uint8Array,
  counter?: number,
): Uint8Array {
  const {
    result,
    outputs: [signature],
  } = withBuffers(
    [message, secretKey],
    [MAX_SIGNATURE_BYTES],
    (wasm, [messagePtr, secretKeyPtr], [signaturePtr]) =>
      wasm.shrincs_sign(
        messagePtr,
        message.length,
        secretKeyPtr,
        counter === undefined ? 0 : 1,
        counter ?? 0,
        signaturePtr,
      ),
  )
  assert.ok(result > 0, 'SHRINCS sign refused the secret key')
  return signature.slice(0, result)
}

/**
 * Verifies a signature of either path with an empty context.
 *
 * @param message - The signed bytes.
 * @param signature - The signature.
 * @param publicKey - The 48-byte public key, without header.
 * @returns Whether the signature is valid.
 */
export function shrincsVerify(
  message: Uint8Array,
  signature: Uint8Array,
  publicKey: Uint8Array,
): boolean {
  return (
    withBuffers(
      [message, signature, publicKey],
      [],
      (wasm, [messagePtr, signaturePtr, publicKeyPtr]) =>
        wasm.shrincs_verify(
          messagePtr,
          message.length,
          signaturePtr,
          signature.length,
          publicKeyPtr,
        ),
    ).result !== 0
  )
}

// SHRINCS (shrincs-bip f6ec72b, SHA-256), as xrpld's KeyType::Shrincs. The
// SHRINCS seed is the first 48 bytes of SHA-512(role tag || seed entropy), and
// an account key is an unbalanced tree of depth 31. A message is signed as its
// SHA-512Half, as xrpld signs it. sign takes the stateless path unless the
// caller names a counter.
const shrincs: SigningScheme = {
  deriveKeypair(entropy: Uint8Array): {
    privateKey: string
    publicKey: string
  } {
    const seed = sha512(concat([SHRINCS_ACCOUNT_ROLE_TAG, entropy])).slice(
      0,
      SEED_BYTES,
    )
    const keys = shrincsKeygen(seed, SHRINCS_ACCOUNT_STRUCTURE)
    return {
      privateKey: SHRINCS_PREFIX + bytesToHex(keys.secretKey),
      publicKey: SHRINCS_PREFIX + bytesToHex(keys.publicKey),
    }
  },

  sign(message: Uint8Array, privateKey: HexString, counter?: number): string {
    assert.ok(message instanceof Uint8Array, 'message must be array of octets')
    assert.ok(
      privateKey.length === SHRINCS_PRIVATE_KEY_BYTES * 2,
      `private key must be ${SHRINCS_PRIVATE_KEY_BYTES} bytes including prefix`,
    )
    // The module takes a 32-bit counter, which a larger number would wrap
    assert.ok(
      counter === undefined ||
        (Number.isInteger(counter) && counter >= 0 && counter <= MAX_COUNTER),
      `counter must be an integer from 0 to ${MAX_COUNTER}`,
    )
    return bytesToHex(
      shrincsSign(
        Sha512.half(message),
        hexToBytes(privateKey.slice(2)),
        counter,
      ),
    )
  },

  verify(
    message: Uint8Array,
    signature: HexString,
    publicKey: string,
  ): boolean {
    // Unlikely to be triggered as these are internal and guarded by getAlgorithmFromKey
    assert.ok(
      publicKey.length === SHRINCS_PUBLIC_KEY_BYTES * 2,
      `public key must be ${SHRINCS_PUBLIC_KEY_BYTES} bytes including prefix`,
    )
    return shrincsVerify(
      Sha512.half(message),
      hexToBytes(signature),
      hexToBytes(publicKey.slice(2)),
    )
  },
}

export default shrincs
