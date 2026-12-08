import { gcm } from '@noble/ciphers/aes.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { utf8ToBytes } from '@noble/hashes/utils.js'
import { ml_kem1024 as mlKem1024 } from '@noble/post-quantum/ml-kem.js'
import {
  bytesToHex,
  concat,
  hexToBytes,
  randomBytes,
  stringToHex,
} from '@xrplf/isomorphic/utils'
import { decodeSeed } from 'ripple-address-codec'

import { ValidationError } from '../errors'
import type { Memo } from '../models/common'
import type { KEMKeySet } from '../models/transactions/kemKeySet'

import type { Wallet } from './index'

const KEM_KEY_INFO = utf8ToBytes('xrpl.js ml-kem-1024 account v1')
const KEM_SEED_BYTES = 64
const MEMO_KEY_INFO = utf8ToBytes('xrpl.js memo v1')
const MEMO_KEY_BYTES = 32
const MEMO_TYPE = stringToHex('ml-kem-1024/aes-256-gcm')
const ML_KEM_1024_CIPHERTEXT_BYTES = 1568
const GCM_NONCE_BYTES = 12

function memoKey(sharedSecret: Uint8Array): Uint8Array {
  return hkdf(sha256, sharedSecret, undefined, MEMO_KEY_INFO, MEMO_KEY_BYTES)
}

/**
 * Derives the account's ML-KEM-1024 key pair from the wallet's seed: the
 * same seed always gives the same pair.
 *
 * @param wallet - The wallet whose seed derives the pair.
 * @returns The encapsulation key (1,568 bytes) and the decapsulation key
 * (3,168 bytes), as hex.
 * @throws ValidationError if the wallet has no seed.
 * @category Utilities
 */
export function deriveKEMKeyPair(wallet: Wallet): {
  publicKey: string
  privateKey: string
} {
  if (wallet.seed == null) {
    throw new ValidationError('deriveKEMKeyPair: the wallet has no seed')
  }
  const entropy = decodeSeed(wallet.seed).bytes
  const { publicKey, secretKey } = mlKem1024.keygen(
    hkdf(sha256, entropy, undefined, KEM_KEY_INFO, KEM_SEED_BYTES),
  )
  return { publicKey: bytesToHex(publicKey), privateKey: bytesToHex(secretKey) }
}

/**
 * Builds the KEMKeySet transaction that registers the wallet's ML-KEM-1024
 * key for its account.
 *
 * @param wallet - The wallet whose seed derives the key.
 * @returns The transaction, to autofill and sign.
 * @throws ValidationError if the wallet has no seed.
 * @category Utilities
 */
export function kemKeySet(wallet: Wallet): KEMKeySet {
  return {
    TransactionType: 'KEMKeySet',
    Account: wallet.classicAddress,
    KEMPublicKey: deriveKEMKeyPair(wallet).publicKey,
  }
}

/**
 * Encrypts text to the holder of an ML-KEM-1024 key, as a memo. MemoData is
 * the ML-KEM-1024 ciphertext (1,568 bytes), the AES-256-GCM nonce (12 bytes)
 * and the sealed UTF-8 text with its 16-byte tag.
 *
 * @param recipientKey - The recipient's ML-KEM-1024 encapsulation key, as hex,
 * such as the KEMPublicKey of its ledger entry.
 * @param text - The text to encrypt.
 * @returns A memo that only the holder of the key can decrypt.
 * @throws Error if recipientKey is not a valid ML-KEM-1024 encapsulation key.
 * @category Utilities
 */
export function encryptMemo(recipientKey: string, text: string): Memo {
  const { cipherText, sharedSecret } = mlKem1024.encapsulate(
    hexToBytes(recipientKey),
  )
  const nonce = randomBytes(GCM_NONCE_BYTES)
  const sealed = gcm(memoKey(sharedSecret), nonce).encrypt(utf8ToBytes(text))
  return {
    Memo: {
      MemoType: MEMO_TYPE,
      MemoData: bytesToHex(concat([cipherText, nonce, sealed])),
    },
  }
}

/**
 * Decrypts a memo that {@link encryptMemo} made for the wallet's ML-KEM-1024
 * key.
 *
 * @param wallet - The wallet whose seed derives the recipient key.
 * @param memo - The memo, as it appears in a transaction's Memos.
 * @returns The text.
 * @throws ValidationError if the memo is not an ml-kem-1024/aes-256-gcm memo
 * or the wallet has no seed.
 * @throws Error if the memo was made for another key or was changed.
 * @category Utilities
 */
export function decryptMemo(wallet: Wallet, memo: Memo): string {
  const { MemoType, MemoData } = memo.Memo
  if (MemoType?.toUpperCase() !== MEMO_TYPE || MemoData == null) {
    throw new ValidationError(
      'decryptMemo: the memo is not an ml-kem-1024/aes-256-gcm memo',
    )
  }
  const data = hexToBytes(MemoData)
  const nonceEnd = ML_KEM_1024_CIPHERTEXT_BYTES + GCM_NONCE_BYTES
  // ML-KEM gives a wrong secret, not an error, for another key's ciphertext;
  // the GCM tag check is what refuses it
  const sharedSecret = mlKem1024.decapsulate(
    data.subarray(0, ML_KEM_1024_CIPHERTEXT_BYTES),
    hexToBytes(deriveKEMKeyPair(wallet).privateKey),
  )
  const text = gcm(
    memoKey(sharedSecret),
    data.subarray(ML_KEM_1024_CIPHERTEXT_BYTES, nonceEnd),
  ).decrypt(data.subarray(nonceEnd))
  return new TextDecoder().decode(text)
}
