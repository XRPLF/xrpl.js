import { assert } from 'chai'
import { decode, encodeForSigning } from 'ripple-binary-codec'
import { verify } from 'ripple-keypairs'

import { hashes, Payment, verifySignature } from '../../src'
import ECDSA from '../../src/ECDSA'
import { Wallet } from '../../src/Wallet'
import vector from '../fixtures/rippled/falconPayment.json'

// The vector's key is PQClean falcon-padded-512's keygen of the seed's
// seed48, and its blob carries PQClean's signature over the Payment's signing
// data. The address and seed are computed apart from xrpl.js. The xrpld
// blob and hash are a standalone xrpld (rippled xrplf/falcon) sign, offline,
// of the same Payment with that seed and key_type falcon.
describe('Wallet with a Falcon key', function () {
  const payment: Payment = { ...vector.transaction, TransactionType: 'Payment' }

  it('fromSeed derives the PQClean key and its address', function () {
    const wallet = Wallet.fromSeed(vector.seed, { algorithm: ECDSA.falcon })
    assert.equal(wallet.publicKey, vector.publicKey)
    assert.equal(wallet.classicAddress, vector.address)
  })

  it('verifySignature accepts the transaction PQClean signed', function () {
    assert.isTrue(verifySignature(vector.signedBlob))
  })

  it('verifySignature accepts the transaction xrpld signed', function () {
    assert.isTrue(verifySignature(vector.xrpldSignedBlob))
    const decoded = decode(vector.xrpldSignedBlob)
    assert.equal(decoded.Account, vector.address)
    assert.equal(decoded.SigningPubKey, vector.publicKey)
    assert.lengthOf(decoded.TxnSignature as string, 666 * 2)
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

  it('sign makes a transaction that verifies and carries the Falcon key', function () {
    const wallet = Wallet.fromSeed(vector.seed, { algorithm: ECDSA.falcon })
    const signed = wallet.sign(payment)
    const decoded = decode(signed.tx_blob)
    assert.equal(decoded.SigningPubKey, vector.publicKey)
    assert.lengthOf(decoded.TxnSignature as string, 666 * 2)
    assert.isTrue(verifySignature(signed.tx_blob))
    assert.isTrue(wallet.verifyTransaction(signed.tx_blob))
  })

  it('generate makes a family seed that derives the same Falcon key', function () {
    const wallet = Wallet.generate(ECDSA.falcon)
    assert.isDefined(wallet.seed)
    const seed = wallet.seed ?? ''
    assert.isTrue(seed.startsWith('s') && !seed.startsWith('sEd'))
    const again = Wallet.fromSeed(seed, { algorithm: ECDSA.falcon })
    assert.equal(again.publicKey, wallet.publicKey)
    assert.lengthOf(wallet.publicKey, 897 * 2)
  })

  it('fromMnemonic with rfc1751 encodes the Falcon seed as a family seed', function () {
    const mnemonic = 'CAB BETH HANK BIRD MEND SIGN GILD ANY KERN HYDE CHAT STUB'
    // The family seed of this mnemonic, as the secp256k1 rfc1751 test expects
    const expectedSeed = 'snVB4iTWYqsWZaj1hkvAy1QzqNbAg'
    const wallet = Wallet.fromMnemonic(mnemonic, {
      mnemonicEncoding: 'rfc1751',
      algorithm: ECDSA.falcon,
    })
    assert.equal(wallet.seed, expectedSeed)
    const again = Wallet.fromSeed(expectedSeed, { algorithm: ECDSA.falcon })
    assert.equal(wallet.publicKey, again.publicKey)
    assert.lengthOf(wallet.publicKey, 897 * 2)
  })
})
