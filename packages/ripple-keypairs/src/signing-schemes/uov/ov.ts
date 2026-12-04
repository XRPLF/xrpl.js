/* eslint-disable no-bitwise -- GF(256) arithmetic is bitwise */
/* eslint-disable id-length -- N, M, V, O, P1, S and the loop indices are the
 * names of pqov and the UOV specification */
/* eslint-disable max-depth, max-params, max-lines-per-function, max-lines, complexity --
 * the loops follow pqov's matrix routines one to one */
import { ctr } from '@noble/ciphers/aes.js'
import { shake256 } from '@noble/hashes/sha3.js'

// UOV OV-Ip with a compressed public key (OV(256,119,45)-pkc), a port of the
// portable code of pqov fac2ec1fe6d8 (src/ov.c, src/ov_keypair.c,
// src/ov_keypair_computation.c, src/ov_publicmap.c, src/parallel_matrix_op.c,
// src/ref/blas_matrix_ref.c, utils/utils_prng.c); pqov is CC0 or Apache-2.0.
//
// Every matrix entry is a vector of M field elements, one for each equation.
// P1 is upper triangular V x V and P3 upper triangular O x O, both packed by
// row; P2 and S are V x O by row; O is V x O by column.
//
// Key generation and signing touch secret values only with arithmetic
// multiplication, as pqov's portable code (gf256_mul, blas_u32.h): no table
// lookup and no branch depends on a secret. There an entry is held in
// LANE_WORDS 32-bit words, four field elements to a word. Verify handles only
// public values and uses a multiplication table.

const N = 119
const M = 45
const V = N - M
const O = M
const PK_SEED_BYTES = 16
export const SEED_BYTES = 32
export const SALT_BYTES = 16
const SIGNATURE_BYTES = N + SALT_BYTES
const P1_ENTRIES = (V * (V + 1)) / 2
const P2_ENTRIES = V * O
const P1_BYTES = M * P1_ENTRIES
const P2_BYTES = M * P2_ENTRIES
const P3_BYTES = (M * O * (O + 1)) / 2
export const PUBLIC_KEY_BYTES = PK_SEED_BYTES + P3_BYTES
const MAX_VINEGAR_ATTEMPTS = 256
// x^8 + x^4 + x^3 + x + 1, the AES field
const GF_REDUCTION = 0x1b
const LANE_WORDS = Math.ceil(M / 4)
const LANE_BYTES = LANE_WORDS * 4
const LANE_HIGH_BITS = 0x80808080
const LANE_LOW_BITS = 0x01010101

// Multiplies each of the four bytes of `a` by x.
function xtimeLanes(a: number): number {
  const high = a & LANE_HIGH_BITS
  return ((a ^ high) << 1) ^ ((high >>> 7) * GF_REDUCTION)
}

/**
 * GF(256) multiplication by arithmetic, as pqov gf256_mul: constant time in
 * both inputs.
 *
 * @param a - A field element.
 * @param b - A field element.
 * @returns a * b.
 */
export function gfMul(a: number, b: number): number {
  let product = 0
  let shifted = a
  for (let bit = 0; bit < 8; bit++) {
    product ^= shifted & -((b >>> bit) & 1)
    shifted = xtimeLanes(shifted)
  }
  return product & 0xff
}

// a^254 = a^-1, and 0 for 0; the exponent is public
function gfInv(a: number): number {
  let result = 1
  let power = a
  for (let exp = 254; exp > 0; exp >>>= 1) {
    if (exp & 1) {
      result = gfMul(result, power)
    }
    power = gfMul(power, power)
  }
  return result
}

// 0xff when x is 0, else 0, for a byte x
function zeroMask(x: number): number {
  return -(((x - 1) >>> 8) & 1) & 0xff
}

// [s * x^k for k < 8]
function scalarPowers(s: number): Uint8Array {
  const powers = new Uint8Array(8)
  let power = s
  for (let bit = 0; bit < 8; bit++) {
    powers[bit] = power
    power = xtimeLanes(power) & 0xff
  }
  return powers
}

// acc[accOff..] += s * vec[vecOff..] over one entry in lanes, where
// pows[powOff..powOff+8) = scalarPowers(s): each bit k of each byte selects
// s * x^k by a 32-bit multiplication by 0 or 1 in each byte.
function maddLanes(
  acc: Uint32Array,
  accOff: number,
  vec: Uint32Array,
  vecOff: number,
  pows: Uint8Array,
  powOff: number,
): void {
  const p0 = pows[powOff]
  const p1 = pows[powOff + 1]
  const p2 = pows[powOff + 2]
  const p3 = pows[powOff + 3]
  const p4 = pows[powOff + 4]
  const p5 = pows[powOff + 5]
  const p6 = pows[powOff + 6]
  const p7 = pows[powOff + 7]
  for (let w = 0; w < LANE_WORDS; w++) {
    const a = vec[vecOff + w]
    acc[accOff + w] ^=
      Math.imul(a & LANE_LOW_BITS, p0) ^
      Math.imul((a >>> 1) & LANE_LOW_BITS, p1) ^
      Math.imul((a >>> 2) & LANE_LOW_BITS, p2) ^
      Math.imul((a >>> 3) & LANE_LOW_BITS, p3) ^
      Math.imul((a >>> 4) & LANE_LOW_BITS, p4) ^
      Math.imul((a >>> 5) & LANE_LOW_BITS, p5) ^
      Math.imul((a >>> 6) & LANE_LOW_BITS, p6) ^
      Math.imul((a >>> 7) & LANE_LOW_BITS, p7)
  }
}

// Entries of M bytes into lanes, LANE_BYTES apart, zero padded
function toLanes(bytes: Uint8Array, entries: number): Uint32Array {
  const lanes = new Uint32Array(entries * LANE_WORDS)
  const view = new Uint8Array(lanes.buffer)
  for (let k = 0; k < entries; k++) {
    view.set(bytes.subarray(k * M, k * M + M), k * LANE_BYTES)
  }
  return lanes
}

let mulTable: Uint8Array | undefined

/**
 * The multiplication table verify uses, made from exponents and logarithms of
 * the generator 0x03: MUL[a * 256 + b] = a * b.
 *
 * @returns The table.
 */
export function getMulTable(): Uint8Array {
  if (mulTable === undefined) {
    const exp = new Uint8Array(255)
    const log = new Uint8Array(256)
    let power = 1
    for (let k = 0; k < 255; k++) {
      exp[k] = power
      log[power] = k
      // power * 0x03 = power * x + power
      power ^= xtimeLanes(power) & 0xff
    }
    mulTable = new Uint8Array(256 * 256)
    for (let a = 1; a < 256; a++) {
      for (let b = 1; b < 256; b++) {
        mulTable[a * 256 + b] = exp[(log[a] + log[b]) % 255]
      }
    }
  }
  return mulTable
}

// acc[accOff..accOff+M) += scalar * vec[vecOff..vecOff+M), public values only
function maddVector(
  mul: Uint8Array,
  acc: Uint8Array,
  accOff: number,
  vec: Uint8Array,
  vecOff: number,
  scalar: number,
): void {
  const row = scalar << 8
  for (let eq = 0; eq < M; eq++) {
    acc[accOff + eq] ^= mul[row | vec[vecOff + eq]]
  }
}

// utils_prng.c: AES-128-CTR keyed by the public seed, nonce 0, from counter 0
function expandPublicInputs(pkSeed: Uint8Array): Uint8Array {
  return ctr(pkSeed, new Uint8Array(16)).encrypt(
    new Uint8Array(P1_BYTES + P2_BYTES),
  )
}

// The parts of a key both the public key and the secret key are made from
interface SeedExpansion {
  pkSeed: Uint8Array
  // O[i * V + j] is row j, column i
  O: Uint8Array
  // scalarPowers of each element of O, 8 apart
  OPowers: Uint8Array
  // P1 in lanes
  P1: Uint32Array
  // F2 = P1 * O + P2, in lanes
  F2: Uint32Array
}

interface SecretKey {
  seed: Uint8Array
  O: Uint8Array
  P1: Uint32Array
  // S = (P1 + P1^T) * O + P2, in lanes
  S: Uint32Array
}

// For each packed P1 entry (r, c), r <= c, add P1(r, c) * O(c, j) to C(r, j)
// (batch_trimat_madd) or P1(r, c) * O(r, j) to C(c, j) (batch_trimatTr_madd).
function addP1TimesO(
  C: Uint32Array,
  P1: Uint32Array,
  OPowers: Uint8Array,
  transpose: boolean,
): void {
  let p1Off = 0
  for (let r = 0; r < V; r++) {
    for (let c = r; c < V; c++) {
      const target = transpose ? c : r
      const source = transpose ? r : c
      for (let j = 0; j < O; j++) {
        maddLanes(
          C,
          (target * O + j) * LANE_WORDS,
          P1,
          p1Off,
          OPowers,
          (j * V + source) * 8,
        )
      }
      p1Off += LANE_WORDS
    }
  }
}

// generate_keypair_pkc up to calculate_F2_P3: pk_seed || O from the seed,
// P1 || P2 from pk_seed, and F2.
function expandSeed(seed: Uint8Array): SeedExpansion {
  const buf = shake256(seed, { dkLen: PK_SEED_BYTES + V * O })
  const pkSeed = buf.slice(0, PK_SEED_BYTES)
  const Omat = buf.slice(PK_SEED_BYTES)
  const OPowers = new Uint8Array(V * O * 8)
  for (let k = 0; k < V * O; k++) {
    OPowers.set(scalarPowers(Omat[k]), k * 8)
  }
  const stream = expandPublicInputs(pkSeed)
  const P1 = toLanes(stream.subarray(0, P1_BYTES), P1_ENTRIES)
  const F2 = toLanes(stream.subarray(P1_BYTES), P2_ENTRIES)
  addP1TimesO(F2, P1, OPowers, false)
  return { pkSeed, O: Omat, OPowers, P1, F2 }
}

// The secret key of ov_sign; F2 becomes S in place.
function secretKeyFromSeed(seed: Uint8Array): SecretKey {
  const { O: Omat, OPowers, P1, F2 } = expandSeed(seed)
  addP1TimesO(F2, P1, OPowers, true)
  return { seed, O: Omat, P1, S: F2 }
}

/**
 * Makes the compressed public key (pk_seed || P3, 46,591 bytes) of a 32-byte
 * seed, as pqov generate_keypair_pkc.
 *
 * @param seed - The 32-byte secret seed.
 * @returns The compressed public key.
 */
export function publicKeyFromSeed(seed: Uint8Array): Uint8Array {
  const { pkSeed, OPowers, F2 } = expandSeed(seed)
  // P3 = upper(O^T * F2) (batch_upper_matTr_x_mat)
  const full = new Uint32Array(O * O * LANE_WORDS)
  for (let i = 0; i < O; i++) {
    for (let k = 0; k < V; k++) {
      for (let j = 0; j < O; j++) {
        maddLanes(
          full,
          (i * O + j) * LANE_WORDS,
          F2,
          (k * O + j) * LANE_WORDS,
          OPowers,
          (i * V + k) * 8,
        )
      }
    }
  }
  const fullBytes = new Uint8Array(full.buffer)
  const publicKey = new Uint8Array(PUBLIC_KEY_BYTES)
  publicKey.set(pkSeed)
  let p3Off = PK_SEED_BYTES
  for (let i = 0; i < O; i++) {
    for (let j = i; j < O; j++) {
      const upper = (i * O + j) * LANE_BYTES
      const lower = (j * O + i) * LANE_BYTES
      for (let eq = 0; eq < M; eq++) {
        publicKey[p3Off + eq] =
          i === j
            ? fullBytes[upper + eq]
            : fullBytes[upper + eq] ^ fullBytes[lower + eq]
      }
      p3Off += M
    }
  }
  return publicKey
}

// gf256mat_gaussian_elim_ref and gf256mat_back_substitute_ref, in constant
// time: `rows` holds O rows of O coefficients and the constant. Returns the
// solution, or undefined when the system is singular; as in pqov, only that
// outcome is visible.
function solve(rows: Uint8Array[]): Uint8Array | undefined {
  let solvable = 1
  for (let i = 0; i < O; i++) {
    const ai = rows[i]
    for (let j = i + 1; j < O; j++) {
      const aj = rows[j]
      const mask = zeroMask(ai[i])
      for (let k = i; k <= O; k++) {
        ai[k] ^= aj[k] & mask
      }
    }
    solvable &= 1 ^ (zeroMask(ai[i]) & 1)
    const pivotInverse = gfInv(ai[i])
    for (let k = i; k <= O; k++) {
      ai[k] = gfMul(ai[k], pivotInverse)
    }
    for (let j = i + 1; j < O; j++) {
      const aj = rows[j]
      const factor = aj[i]
      for (let k = i; k <= O; k++) {
        aj[k] ^= gfMul(ai[k], factor)
      }
    }
  }
  if (solvable === 0) {
    return undefined
  }
  const x = new Uint8Array(O)
  for (let i = 0; i < O; i++) {
    x[i] = rows[i][O]
  }
  for (let i = O - 1; i > 0; i--) {
    for (let j = 0; j < i; j++) {
      x[j] ^= gfMul(x[i], rows[j][i])
    }
  }
  return x
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

/**
 * Signs a message with the key of a 32-byte seed, as pqov ov_sign with the
 * secret key of generate_keypair_pkc.
 *
 * @param seed - The 32-byte secret seed.
 * @param message - The message.
 * @param salt - The 16-byte salt; pqov draws it at random.
 * @returns The 135-byte signature: w || salt.
 * @throws Error when 256 vinegar attempts give no solvable system.
 */
export function sign(
  seed: Uint8Array,
  message: Uint8Array,
  salt: Uint8Array,
): Uint8Array {
  if (salt.length !== SALT_BYTES) {
    throw new Error(`UOV salt must be ${SALT_BYTES} bytes`)
  }
  const sk = secretKeyFromSeed(seed)
  const target = shake256(concat(message, salt), { dkLen: M })
  const vinegarInput = concat(message, salt, sk.seed, new Uint8Array(1))

  for (let attempt = 0; attempt < MAX_VINEGAR_ATTEMPTS; attempt++) {
    vinegarInput[vinegarInput.length - 1] = attempt
    const vinegar = shake256(vinegarInput, { dkLen: V })

    // l1(i)[eq] = sum_k vinegar[k] * S(k, i)[eq]
    const l1 = new Uint32Array(O * LANE_WORDS)
    for (let k = 0; k < V; k++) {
      const pows = scalarPowers(vinegar[k])
      for (let i = 0; i < O; i++) {
        maddLanes(l1, i * LANE_WORDS, sk.S, (k * O + i) * LANE_WORDS, pows, 0)
      }
    }
    // constant = target + sum_{i <= j} vinegar[i] vinegar[j] P1(i, j)
    const constant = toLanes(target, 1)
    let p1Off = 0
    for (let i = 0; i < V; i++) {
      for (let j = i; j < V; j++) {
        const pows = scalarPowers(gfMul(vinegar[i], vinegar[j]))
        maddLanes(constant, 0, sk.P1, p1Off, pows, 0)
        p1Off += LANE_WORDS
      }
    }

    const l1Bytes = new Uint8Array(l1.buffer)
    const constantBytes = new Uint8Array(constant.buffer)
    const rows: Uint8Array[] = []
    for (let eq = 0; eq < M; eq++) {
      const row = new Uint8Array(O + 1)
      for (let i = 0; i < O; i++) {
        row[i] = l1Bytes[i * LANE_BYTES + eq]
      }
      row[O] = constantBytes[eq]
      rows.push(row)
    }
    const x = solve(rows)
    if (x !== undefined) {
      // w = (vinegar + O * x) || x
      const signature = new Uint8Array(SIGNATURE_BYTES)
      for (let j = 0; j < V; j++) {
        let w = vinegar[j]
        for (let i = 0; i < O; i++) {
          w ^= gfMul(sk.O[i * V + j], x[i])
        }
        signature[j] = w
      }
      signature.set(x, V)
      signature.set(salt, N)
      return signature
    }
  }
  throw new Error('UOV signing found no vinegar that solves the system')
}

// acc[coef * M..] += vec[vecOff..vecOff+M): the bucket of coefficient coef
function addToBucket(
  acc: Uint8Array,
  coef: number,
  vec: Uint8Array,
  vecOff: number,
): void {
  const bucketOff = coef * M
  for (let eq = 0; eq < M; eq++) {
    acc[bucketOff + eq] ^= vec[vecOff + eq]
  }
}

/**
 * Verifies a signature with a compressed public key, as pqov
 * ov_expand_and_verify.
 *
 * @param publicKey - The 46,591-byte compressed public key.
 * @param message - The message.
 * @param signature - The signature.
 * @returns Whether the signature is 135 bytes and verifies.
 */
export function verify(
  publicKey: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array,
): boolean {
  if (
    publicKey.length !== PUBLIC_KEY_BYTES ||
    signature.length !== SIGNATURE_BYTES
  ) {
    return false
  }
  const mul = getMulTable()
  const stream = expandPublicInputs(publicKey.subarray(0, PK_SEED_BYTES))
  const P3 = publicKey.subarray(PK_SEED_BYTES)

  // ov_publicmap: add each entry to the bucket of its coefficient
  // x_i * x_j, then sum coefficient * bucket.
  const buckets = new Uint8Array(256 * M)
  let off = 0
  for (let i = 0; i < V; i++) {
    const xi = signature[i] << 8
    for (let j = i; j < V; j++) {
      addToBucket(buckets, mul[xi | signature[j]], stream, off)
      off += M
    }
  }
  for (let i = 0; i < V; i++) {
    const xi = signature[i] << 8
    for (let j = V; j < N; j++) {
      addToBucket(buckets, mul[xi | signature[j]], stream, off)
      off += M
    }
  }
  off = 0
  for (let i = V; i < N; i++) {
    const xi = signature[i] << 8
    for (let j = i; j < N; j++) {
      addToBucket(buckets, mul[xi | signature[j]], P3, off)
      off += M
    }
  }
  const evaluated = new Uint8Array(M)
  for (let coef = 1; coef < 256; coef++) {
    maddVector(mul, evaluated, 0, buckets, coef * M, coef)
  }

  const expected = shake256(concat(message, signature.subarray(N)), {
    dkLen: M,
  })
  let diff = 0
  for (let eq = 0; eq < M; eq++) {
    diff |= evaluated[eq] ^ expected[eq]
  }
  return diff === 0
}
