import { assert } from 'chai'

import { ECDSA, Payment, Wallet } from '../../../src'
import serverUrl from '../serverUrl'
import {
  setupClient,
  teardownClient,
  type XrplIntegrationTestContext,
} from '../setup'
import {
  fundAccount,
  getXRPBalance,
  isAmendmentKnown,
  testTransaction,
} from '../utils'

// how long before each test case times out
const TIMEOUT = 60000

// An ML-DSA-44 public key is 1,312 bytes, with no prefix byte
const DILITHIUM_PUBLIC_KEY_HEX_LENGTH = 2624
const AMOUNT = '1000000'

describe('Dilithium', function () {
  let testContext: XrplIntegrationTestContext

  beforeEach(async () => {
    testContext = await setupClient(serverUrl)
  })
  afterEach(async () => teardownClient(testContext))

  it(
    'a payment signed by a Dilithium key succeeds',
    async () => {
      const { client } = testContext
      // Runs only against an xrpld that has Dilithium keys (branch xrplf/quantum).
      if (!(await isAmendmentKnown(client, 'Quantum'))) {
        return
      }
      const dilithiumWallet = Wallet.generate(ECDSA.dilithium)
      await fundAccount(client, dilithiumWallet)

      const destination = testContext.wallet.classicAddress
      const balanceBefore = await getXRPBalance(client, destination)
      const payment: Payment = {
        TransactionType: 'Payment',
        Account: dilithiumWallet.classicAddress,
        Destination: destination,
        Amount: AMOUNT,
      }
      const response = await testTransaction(client, payment, dilithiumWallet)

      const signingPubKey = response.result.tx_json.SigningPubKey ?? ''
      assert.equal(signingPubKey, dilithiumWallet.publicKey)
      assert.lengthOf(signingPubKey, DILITHIUM_PUBLIC_KEY_HEX_LENGTH)
      assert.equal(
        await getXRPBalance(client, destination),
        String(Number(balanceBefore) + Number(AMOUNT)),
      )
    },
    TIMEOUT,
  )
})
