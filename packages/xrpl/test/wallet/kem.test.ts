import { ml_kem1024 as mlKem1024 } from '@noble/post-quantum/ml-kem.js'
import { sha256 } from '@xrplf/isomorphic/sha256'
import { bytesToHex, hexToBytes } from '@xrplf/isomorphic/utils'
import { assert } from 'chai'

import {
  decryptMemo,
  deriveKEMKeyPair,
  encryptMemo,
  kemKeySet,
  validate,
  ValidationError,
  Wallet,
} from '../../src'

// The genesis seed (entropy DEDCE9CE67B451D852FD4E846FCDE31C). The expected
// key hash was computed apart from xrpl.js: Python's hmac HKDF-SHA256 of the
// entropy, then OpenSSL 4.1.0 ML-KEM-1024 keygen of that 64-byte seed.
const SEED = 'snoPBrXtMeMyMHUVTgbuqAfg1SUTb'
const SEED_KEY_SHA256 =
  '160BDC35295456C4CA986A32E20DA9956CE54615118DADE5A3747A367F2A6482'
// Hex of "ml-kem-1024/aes-256-gcm"
const MEMO_TYPE = '6D6C2D6B656D2D313032342F6165732D3235362D67636D'
const CIPHERTEXT_BYTES = 1568
const NONCE_BYTES = 12
const TAG_BYTES = 16
const TEXT = 'Grüße, B ✓'
// UTF-8 length of TEXT: 7 ASCII characters, and ü, ß and ✓ take 2, 2 and 3
const TEXT_BYTES = 14

describe('ML-KEM-1024 account keys and encrypted memos', function () {
  it('derives the same ML-KEM-1024 key from the same seed', function () {
    const { publicKey, privateKey } = deriveKEMKeyPair(Wallet.fromSeed(SEED))
    assert.equal(bytesToHex(sha256(hexToBytes(publicKey))), SEED_KEY_SHA256)
    assert.lengthOf(privateKey, 3168 * 2)
  })

  it('matches the key rippled gets from seed bytes 0 to 63', function () {
    // The same vector is in XRPLF/rippled xrplf/alphanet-pq-kem
    // src/tests/libxrpl/crypto/MLKEM.cpp, where OpenSSL makes the key
    const seed = Uint8Array.from({ length: 64 }, (_, index) => index)
    const { publicKey } = mlKem1024.keygen(seed)
    assert.equal(
      bytesToHex(sha256(publicKey)),
      'C7B8FA0AA471D5AE18922D6CCAD5B31E1D84F92AE723ABFD13747018740A8530',
    )
  })

  it('builds a valid KEMKeySet that registers the derived key', function () {
    const wallet = Wallet.fromSeed(SEED)
    const tx = kemKeySet(wallet)
    assert.doesNotThrow(() => validate(tx))
    assert.equal(tx.Account, 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh')
    assert.equal(
      bytesToHex(sha256(hexToBytes(tx.KEMPublicKey ?? ''))),
      SEED_KEY_SHA256,
    )
  })

  it('decrypts a memo with the recipient wallet', function () {
    const recipient = Wallet.generate()
    const memo = encryptMemo(deriveKEMKeyPair(recipient).publicKey, TEXT)
    assert.equal(memo.Memo.MemoType, MEMO_TYPE)
    assert.lengthOf(
      memo.Memo.MemoData ?? '',
      (CIPHERTEXT_BYTES + NONCE_BYTES + TEXT_BYTES + TAG_BYTES) * 2,
    )
    assert.equal(decryptMemo(recipient, memo), TEXT)
  })

  it('refuses a memo with another wallet', function () {
    const recipient = Wallet.generate()
    const memo = encryptMemo(deriveKEMKeyPair(recipient).publicKey, TEXT)
    assert.throws(
      () => decryptMemo(Wallet.generate(), memo),
      Error,
      'aes-gcm: invalid tag',
    )
  })

  it('refuses a memo with one changed byte', function () {
    const recipient = Wallet.generate()
    const memo = encryptMemo(deriveKEMKeyPair(recipient).publicKey, TEXT)
    const data = memo.Memo.MemoData ?? ''
    // The first byte of the sealed text
    const at = (CIPHERTEXT_BYTES + NONCE_BYTES) * 2
    const changed = data.slice(at, at + 2) === '00' ? '01' : '00'
    const tampered = {
      Memo: {
        ...memo.Memo,
        MemoData: data.slice(0, at) + changed + data.slice(at + 2),
      },
    }
    assert.throws(
      () => decryptMemo(recipient, tampered),
      Error,
      'aes-gcm: invalid tag',
    )
  })

  it('throws for a wallet with no seed', function () {
    const seeded = Wallet.fromSeed(SEED)
    const wallet = new Wallet(seeded.publicKey, seeded.privateKey)
    assert.throws(
      () => deriveKEMKeyPair(wallet),
      ValidationError,
      'deriveKEMKeyPair: the wallet has no seed',
    )
  })
})
