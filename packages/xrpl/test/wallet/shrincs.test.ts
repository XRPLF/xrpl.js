import { assert } from 'chai'
import { decode } from 'ripple-binary-codec'

import { Payment, verifySignature } from '../../src'
import ECDSA from '../../src/ECDSA'
import { Wallet } from '../../src/Wallet'

// The seed of entropy 000102...0F. Its public key, behind the 0xF7 header, is
// what shrincs-rs 4bef57d3b9 derives natively for an account key
// (ripple-keypairs test/fixtures/shrincs.json).
const SEED = 'sp6JdwovBCsiwnMhXuvZGZtPUoGVj'
const PUBLIC_KEY =
  'F7B6634E0CC6D85B10662ED7FD042A993AEE8FD3DC98C1C4A6BF98B47D06E86E448C8C174D13B73B013757E9ECCE4CE8BC'
const STATELESS_INDICATOR = 'FF'
// Two signatures, one of them stateless, in the WASM module take about 1 s in Node
const SIGN_TIMEOUT_MS = 30000

describe('Wallet with a SHRINCS key', function () {
  it('fromSeed derives the account key shrincs-rs derives', function () {
    const wallet = Wallet.fromSeed(SEED, { algorithm: ECDSA.shrincs })
    assert.equal(wallet.publicKey, PUBLIC_KEY)
  })

  it(
    'sign uses counter 0 once, then signs stateless, and both verify',
    function () {
      const wallet = Wallet.fromSeed(SEED, { algorithm: ECDSA.shrincs })
      const payment: Payment = {
        TransactionType: 'Payment',
        Account: wallet.classicAddress,
        Destination: 'rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe',
        Amount: '1000000',
        Fee: '12',
        Sequence: 3,
      }

      const first = wallet.sign(payment)
      const second = wallet.sign(payment)

      const firstSignature = decode(first.tx_blob).TxnSignature as string
      const secondSignature = decode(second.tx_blob).TxnSignature as string
      // Counter 0 of an unbalanced tree of depth 31: the 548-byte leaf
      assert.lengthOf(firstSignature, 548 * 2)
      assert.notEqual(firstSignature.slice(0, 2), STATELESS_INDICATOR)
      assert.lengthOf(secondSignature, 5777 * 2)
      assert.equal(secondSignature.slice(0, 2), STATELESS_INDICATOR)
      assert.isTrue(verifySignature(first.tx_blob))
      assert.isTrue(verifySignature(second.tx_blob))
    },
    SIGN_TIMEOUT_MS,
  )

  it('fromMnemonic with rfc1751 encodes the SHRINCS seed as a family seed', function () {
    const mnemonic = 'CAB BETH HANK BIRD MEND SIGN GILD ANY KERN HYDE CHAT STUB'
    // The family seed of this mnemonic, as the secp256k1 rfc1751 test expects
    const expectedSeed = 'snVB4iTWYqsWZaj1hkvAy1QzqNbAg'
    const wallet = Wallet.fromMnemonic(mnemonic, {
      mnemonicEncoding: 'rfc1751',
      algorithm: ECDSA.shrincs,
    })
    assert.equal(wallet.seed, expectedSeed)
  })
})
