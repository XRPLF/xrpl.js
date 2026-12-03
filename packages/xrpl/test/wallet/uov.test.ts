import { assert } from 'chai'
import { encodeAccountID } from 'ripple-address-codec'
import { decode, encode } from 'ripple-binary-codec'
import { deriveKeypair } from 'ripple-keypairs'

import { PQKeySet, verifySignature } from '../../src'
import ECDSA from '../../src/ECDSA'
import { Wallet } from '../../src/Wallet'

const SEED = 'ssTzt9thjP4Ss396aTL5kXHN2dCVn'
const KEY_FORM_BYTES = 46593
const ACCOUNT_REFERENCE_BYTES = 21

describe('Wallet with a UOV key', function () {
  const wallet = Wallet.fromSeed(SEED, { algorithm: ECDSA.uov })

  it('fromSeed gives the account reference, key form and address', function () {
    const keypair = deriveKeypair(SEED, { algorithm: 'uov' })
    assert.equal(wallet.publicKey, keypair.publicKey)
    assert.equal(wallet.keyForm, keypair.keyForm)
    assert.lengthOf(wallet.publicKey, ACCOUNT_REFERENCE_BYTES * 2)
    assert.isTrue(wallet.publicKey.startsWith('F1'))
    assert.lengthOf(wallet.keyForm ?? '', KEY_FORM_BYTES * 2)
    // The AccountID of the reference is its key id
    assert.equal(
      wallet.classicAddress,
      encodeAccountID(Buffer.from(wallet.publicKey.slice(2), 'hex')),
    )
  })

  it('signs a PQKeySet that publishes its own key form', function () {
    const tx: PQKeySet = {
      TransactionType: 'PQKeySet',
      Account: wallet.classicAddress,
      Fee: '46605',
      Sequence: 1,
      PQPublicKey: wallet.keyForm,
    }
    const signed = wallet.sign(tx)
    const decoded = decode(signed.tx_blob)
    assert.equal(decoded.SigningPubKey, wallet.publicKey)
    assert.equal(decoded.PQPublicKey, wallet.keyForm)
    assert.lengthOf(decoded.TxnSignature as string, 135 * 2)
    assert.isTrue(verifySignature(signed.tx_blob, wallet.keyForm))
    assert.isTrue(wallet.verifyTransaction(signed.tx_blob))
  })

  it('verifyTransaction refuses a changed transaction', function () {
    const tx: PQKeySet = {
      TransactionType: 'PQKeySet',
      Account: wallet.classicAddress,
      Fee: '46605',
      Sequence: 1,
      PQPublicKey: wallet.keyForm,
    }
    const decoded = decode(wallet.sign(tx).tx_blob)
    assert.isFalse(
      wallet.verifyTransaction(encode({ ...decoded, Sequence: 2 })),
    )
  })

  it('generate makes a family seed that derives the same UOV key', function () {
    const generated = Wallet.generate(ECDSA.uov)
    const seed = generated.seed ?? ''
    assert.isTrue(seed.startsWith('s') && !seed.startsWith('sEd'))
    const again = Wallet.fromSeed(seed, { algorithm: ECDSA.uov })
    assert.equal(again.publicKey, generated.publicKey)
    assert.equal(again.keyForm, generated.keyForm)
  })

  it('fromMnemonic with rfc1751 encodes the UOV seed as a family seed', function () {
    const mnemonic = 'CAB BETH HANK BIRD MEND SIGN GILD ANY KERN HYDE CHAT STUB'
    // The family seed of this mnemonic, as the secp256k1 rfc1751 test expects
    const expectedSeed = 'snVB4iTWYqsWZaj1hkvAy1QzqNbAg'
    const fromMnemonic = Wallet.fromMnemonic(mnemonic, {
      mnemonicEncoding: 'rfc1751',
      algorithm: ECDSA.uov,
    })
    assert.equal(fromMnemonic.seed, expectedSeed)
  })
})
