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

const N = 119
const M = 45
const V = N - M
const O = M
const PK_SEED_BYTES = 16
export const SEED_BYTES = 32
export const SALT_BYTES = 16
const SIGNATURE_BYTES = N + SALT_BYTES
const P1_BYTES = (M * V * (V + 1)) / 2
const P2_BYTES = M * V * O
const P3_BYTES = (M * O * (O + 1)) / 2
export const PUBLIC_KEY_BYTES = PK_SEED_BYTES + P3_BYTES
const MAX_VINEGAR_ATTEMPTS = 256
// x^8 + x^4 + x^3 + x + 1, the AES field
const GF_REDUCTION = 0x1b

function gfMul(a: number, b: number): number {
  let product = 0
  let shifted = a
  for (let bit = 0; bit < 8; bit++) {
    if ((b >> bit) & 1) {
      product ^= shifted
    }
    shifted = ((shifted << 1) ^ ((shifted >> 7) * GF_REDUCTION)) & 0xff
  }
  return product
}

let mulTable: Uint8Array | undefined

// MUL[a * 256 + b] = a * b
function getMulTable(): Uint8Array {
  if (mulTable === undefined) {
    mulTable = new Uint8Array(256 * 256)
    for (let a = 0; a < 256; a++) {
      for (let b = 0; b < 256; b++) {
        mulTable[a * 256 + b] = gfMul(a, b)
      }
    }
  }
  return mulTable
}

function gfInv(a: number): number {
  const mul = getMulTable()
  // a^254 = a^-1, and 0 for 0
  let result = 1
  let power = a
  for (let exp = 254; exp > 0; exp >>= 1) {
    if (exp & 1) {
      result = mul[result * 256 + power]
    }
    power = mul[power * 256 + power]
  }
  return result
}

// acc[accOff..accOff+M) += scalar * vec[vecOff..vecOff+M)
function maddVector(
  mul: Uint8Array,
  acc: Uint8Array,
  accOff: number,
  vec: Uint8Array,
  vecOff: number,
  scalar: number,
): void {
  if (scalar === 0) {
    return
  }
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
  P1: Uint8Array
  // F2 = P1 * O + P2
  F2: Uint8Array
}

interface SecretKey {
  seed: Uint8Array
  O: Uint8Array
  P1: Uint8Array
  // S = (P1 + P1^T) * O + P2
  S: Uint8Array
}

// For each packed P1 entry (r, c), r <= c, add P1(r, c) * O(c, j) to C(r, j)
// (batch_trimat_madd) or P1(r, c) * O(r, j) to C(c, j) (batch_trimatTr_madd).
function addP1TimesO(
  mul: Uint8Array,
  C: Uint8Array,
  P1: Uint8Array,
  Omat: Uint8Array,
  transpose: boolean,
): void {
  let p1Off = 0
  for (let r = 0; r < V; r++) {
    for (let c = r; c < V; c++) {
      const target = transpose ? c : r
      const source = transpose ? r : c
      for (let j = 0; j < O; j++) {
        maddVector(
          mul,
          C,
          (target * O + j) * M,
          P1,
          p1Off,
          Omat[j * V + source],
        )
      }
      p1Off += M
    }
  }
}

// generate_keypair_pkc up to calculate_F2_P3: pk_seed || O from the seed,
// P1 || P2 from pk_seed, and F2.
function expandSeed(seed: Uint8Array): SeedExpansion {
  const buf = shake256(seed, { dkLen: PK_SEED_BYTES + V * O })
  const pkSeed = buf.slice(0, PK_SEED_BYTES)
  const Omat = buf.slice(PK_SEED_BYTES)
  const stream = expandPublicInputs(pkSeed)
  const P1 = stream.subarray(0, P1_BYTES)
  const F2 = stream.slice(P1_BYTES)
  addP1TimesO(getMulTable(), F2, P1, Omat, false)
  return { pkSeed, O: Omat, P1, F2 }
}

// The secret key of ov_sign; F2 becomes S in place.
function secretKeyFromSeed(seed: Uint8Array): SecretKey {
  const { O: Omat, P1, F2 } = expandSeed(seed)
  addP1TimesO(getMulTable(), F2, P1, Omat, true)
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
  const mul = getMulTable()
  const { pkSeed, O: Omat, F2 } = expandSeed(seed)
  // P3 = upper(O^T * F2) (batch_upper_matTr_x_mat)
  const full = new Uint8Array(O * O * M)
  for (let i = 0; i < O; i++) {
    for (let k = 0; k < V; k++) {
      const coef = Omat[i * V + k]
      for (let j = 0; j < O; j++) {
        maddVector(mul, full, (i * O + j) * M, F2, (k * O + j) * M, coef)
      }
    }
  }
  const publicKey = new Uint8Array(PUBLIC_KEY_BYTES)
  publicKey.set(pkSeed)
  let p3Off = PK_SEED_BYTES
  for (let i = 0; i < O; i++) {
    for (let j = i; j < O; j++) {
      const upper = (i * O + j) * M
      const lower = (j * O + i) * M
      for (let eq = 0; eq < M; eq++) {
        publicKey[p3Off + eq] =
          i === j ? full[upper + eq] : full[upper + eq] ^ full[lower + eq]
      }
      p3Off += M
    }
  }
  return publicKey
}

// gf256mat_gaussian_elim_ref and gf256mat_back_substitute_ref. `rows` holds
// O rows of O coefficients and the constant; returns the solution, or
// undefined when the system is singular.
function solve(mul: Uint8Array, rows: Uint8Array[]): Uint8Array | undefined {
  for (let i = 0; i < O; i++) {
    const ai = rows[i]
    for (let j = i + 1; j < O && ai[i] === 0; j++) {
      const aj = rows[j]
      for (let k = i; k <= O; k++) {
        ai[k] ^= aj[k]
      }
    }
    if (ai[i] === 0) {
      return undefined
    }
    const pivotRow = gfInv(ai[i]) << 8
    for (let k = i; k <= O; k++) {
      ai[k] = mul[pivotRow | ai[k]]
    }
    for (let j = i + 1; j < O; j++) {
      const aj = rows[j]
      const factor = aj[i] << 8
      if (factor !== 0) {
        for (let k = i; k <= O; k++) {
          aj[k] ^= mul[factor | ai[k]]
        }
      }
    }
  }
  const x = new Uint8Array(O)
  for (let i = 0; i < O; i++) {
    x[i] = rows[i][O]
  }
  for (let i = O - 1; i > 0; i--) {
    const xi = x[i] << 8
    for (let j = 0; j < i; j++) {
      x[j] ^= mul[xi | rows[j][i]]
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
  const mul = getMulTable()
  const sk = secretKeyFromSeed(seed)
  const target = shake256(concat(message, salt), { dkLen: M })
  const vinegarInput = concat(message, salt, sk.seed, new Uint8Array(1))

  for (let attempt = 0; attempt < MAX_VINEGAR_ATTEMPTS; attempt++) {
    vinegarInput[vinegarInput.length - 1] = attempt
    const vinegar = shake256(vinegarInput, { dkLen: V })

    // l1[i * M + eq] = sum_k vinegar[k] * S(k, i)[eq]
    const l1 = new Uint8Array(O * M)
    for (let k = 0; k < V; k++) {
      for (let i = 0; i < O; i++) {
        maddVector(mul, l1, i * M, sk.S, (k * O + i) * M, vinegar[k])
      }
    }
    // constant = target + sum_{i <= j} vinegar[i] vinegar[j] P1(i, j)
    const constant = target.slice()
    let p1Off = 0
    for (let i = 0; i < V; i++) {
      const vi = vinegar[i] << 8
      for (let j = i; j < V; j++) {
        maddVector(mul, constant, 0, sk.P1, p1Off, mul[vi | vinegar[j]])
        p1Off += M
      }
    }

    const rows: Uint8Array[] = []
    for (let eq = 0; eq < M; eq++) {
      const row = new Uint8Array(O + 1)
      for (let i = 0; i < O; i++) {
        row[i] = l1[i * M + eq]
      }
      row[O] = constant[eq]
      rows.push(row)
    }
    const x = solve(mul, rows)
    if (x !== undefined) {
      // w = (vinegar + O * x) || x
      const signature = new Uint8Array(SIGNATURE_BYTES)
      for (let j = 0; j < V; j++) {
        let w = vinegar[j]
        for (let i = 0; i < O; i++) {
          w ^= mul[(sk.O[i * V + j] << 8) | x[i]]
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
