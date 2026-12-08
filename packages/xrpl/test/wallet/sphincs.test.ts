import { assert } from 'chai'
import { decode, encodeForSigning } from 'ripple-binary-codec'
import { verify } from 'ripple-keypairs'

import { hashes, Payment, verifySignature } from '../../src'
import ECDSA from '../../src/ECDSA'
import { Wallet } from '../../src/Wallet'
import vector from '../fixtures/rippled/sphincsPayment.json'

// The vector's key is slhdsa-c's (liboqs 0.16.0) keygen of the seed's seed48,
// and its blob carries slhdsa-c's signature over the Payment's signing data,
// serialized by hand. The address and seed are computed apart from xrpl.js.
// The address and public key equal a standalone xrpld's (rippled
// xrplf/sphincs) wallet_propose of the seed with key_type sphincs. The xrpld
// blob and hash are that xrpld's sign, offline, of the same Payment.

// One SLH-DSA-SHA2-128s sign in @noble/post-quantum takes about 1.3 s
const SIGN_TIMEOUT_MS = 30000

describe('Wallet with a SPHINCS+ key', function () {
  const payment: Payment = { ...vector.transaction, TransactionType: 'Payment' }

  it(
    'fromSeed derives the slhdsa-c key and its address',
    function () {
      const wallet = Wallet.fromSeed(vector.seed, { algorithm: ECDSA.sphincs })
      assert.equal(wallet.publicKey, vector.publicKey)
      assert.equal(wallet.classicAddress, vector.address)
    },
    SIGN_TIMEOUT_MS,
  )

  it('verifySignature accepts the transaction slhdsa-c signed', function () {
    assert.isTrue(verifySignature(vector.signedBlob))
    const decoded = decode(vector.signedBlob)
    assert.equal(decoded.Account, vector.address)
    assert.equal(decoded.SigningPubKey, vector.publicKey)
    assert.lengthOf(decoded.TxnSignature as string, 7856 * 2)
  })

  it('verifySignature accepts the transaction xrpld signed', function () {
    assert.isTrue(verifySignature(vector.xrpldSignedBlob))
    const decoded = decode(vector.xrpldSignedBlob)
    assert.equal(decoded.Account, vector.address)
    assert.equal(decoded.SigningPubKey, vector.publicKey)
    assert.lengthOf(decoded.TxnSignature as string, 7856 * 2)
    assert.equal(hashes.hashSignedTx(vector.xrpldSignedBlob), vector.xrpldHash)
  })

  it('encodes the signing data xrpld signed from the transaction JSON', function () {
    const { TxnSignature, ...signedFields } = decode(vector.xrpldSignedBlob)
    const signingData = encodeForSigning({
      ...vector.transaction,
      SigningPubKey: vector.publicKey,
    })
    assert.equal(signingData, encodeForSigning(signedFields))
    assert.isTrue(verify(signingData, TxnSignature as string, vector.publicKey))
  })

  it('encodes the signing data slhdsa-c signed from the transaction JSON', function () {
    const { TxnSignature, ...signedFields } = decode(vector.signedBlob)
    const signingData = encodeForSigning({
      ...vector.transaction,
      SigningPubKey: vector.publicKey,
    })
    assert.equal(signingData, encodeForSigning(signedFields))
    assert.isTrue(verify(signingData, TxnSignature as string, vector.publicKey))
  })

  it(
    'sign makes a transaction that verifies and carries the SPHINCS+ key',
    function () {
      const wallet = Wallet.fromSeed(vector.seed, { algorithm: ECDSA.sphincs })
      const signed = wallet.sign(payment)
      const decoded = decode(signed.tx_blob)
      assert.equal(decoded.SigningPubKey, vector.publicKey)
      assert.lengthOf(decoded.TxnSignature as string, 7856 * 2)
      assert.isTrue(verifySignature(signed.tx_blob))
      assert.isTrue(wallet.verifyTransaction(signed.tx_blob))
    },
    SIGN_TIMEOUT_MS,
  )

  it(
    'generate makes a family seed and a SPHINCS+ key',
    function () {
      const wallet = Wallet.generate(ECDSA.sphincs)
      assert.isDefined(wallet.seed)
      const seed = wallet.seed ?? ''
      assert.isTrue(seed.startsWith('s') && !seed.startsWith('sEd'))
      assert.lengthOf(wallet.publicKey, 33 * 2)
      assert.isTrue(wallet.publicKey.startsWith('F5'))
    },
    SIGN_TIMEOUT_MS,
  )

  it(
    'fromMnemonic with rfc1751 encodes the SPHINCS+ seed as a family seed',
    function () {
      const mnemonic =
        'CAB BETH HANK BIRD MEND SIGN GILD ANY KERN HYDE CHAT STUB'
      // The family seed of this mnemonic, as the secp256k1 rfc1751 test expects
      const expectedSeed = 'snVB4iTWYqsWZaj1hkvAy1QzqNbAg'
      const wallet = Wallet.fromMnemonic(mnemonic, {
        mnemonicEncoding: 'rfc1751',
        algorithm: ECDSA.sphincs,
      })
      assert.equal(wallet.seed, expectedSeed)
      assert.lengthOf(wallet.publicKey, 33 * 2)
      assert.isTrue(wallet.publicKey.startsWith('F5'))
    },
    SIGN_TIMEOUT_MS,
  )
})
