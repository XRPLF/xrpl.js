import { assert } from 'chai'

import {
  ECDSA,
  LedgerEntryRequest,
  LedgerEntryResponse,
  Payment,
  PQKeySet,
  Wallet,
} from '../../../src'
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
  ledgerAccept,
  testTransaction,
} from '../utils'

// how long before each test case times out
const TIMEOUT = 60000

// A key form is 0xF0, the type 0x01 (OV-Ip) and the 46,591-byte key
const KEY_FORM_PREFIX = 'F001'
const UOV_OV_IP_TYPE = 1
// An account reference is 0xF1 and the 20-byte key id
const ACCOUNT_REFERENCE_HEX_LENGTH = 42
const AMOUNT = '1000000'

interface PQPublicKeyEntry {
  LedgerEntryType: 'PQPublicKey'
  Owner: string
  PQPublicKeyType: number
  PQPublicKeyData: string
}

describe('PQKeySet', function () {
  let testContext: XrplIntegrationTestContext

  beforeEach(async () => {
    testContext = await setupClient(serverUrl)
  })
  afterEach(async () => teardownClient(testContext))

  it(
    'publishes a UOV key, then a payment signed by its reference succeeds',
    async () => {
      const { client } = testContext
      // Runs only against an xrpld that has UOV keys (branch xrplf/uov).
      if (!(await isAmendmentKnown(client, 'QuantumUOV'))) {
        return
      }
      const uovWallet = Wallet.generate(ECDSA.uov)
      const keyForm = uovWallet.keyForm ?? ''
      await fundAccount(client, uovWallet)

      const keySetTx: PQKeySet = {
        TransactionType: 'PQKeySet',
        Account: uovWallet.classicAddress,
        PQPublicKey: keyForm,
      }
      await testTransaction(client, keySetTx, uovWallet)

      const entry = await client.request<
        LedgerEntryRequest,
        2,
        LedgerEntryResponse<PQPublicKeyEntry>
      >({
        command: 'ledger_entry',
        pq_public_key: uovWallet.publicKey,
        ledger_index: 'validated',
      })
      const node = entry.result.node
      if (node == null) {
        throw new Error('ledger_entry gave no PQPublicKey entry')
      }
      assert.equal(node.LedgerEntryType, 'PQPublicKey')
      assert.equal(node.Owner, uovWallet.classicAddress)
      assert.equal(node.PQPublicKeyType, UOV_OV_IP_TYPE)
      assert.equal(
        node.PQPublicKeyData.toUpperCase(),
        keyForm.slice(KEY_FORM_PREFIX.length).toUpperCase(),
      )

      const destination = testContext.wallet.classicAddress
      const balanceBefore = await getXRPBalance(client, destination)
      const payment: Payment = {
        TransactionType: 'Payment',
        Account: uovWallet.classicAddress,
        Destination: destination,
        Amount: AMOUNT,
      }
      const response = await testTransaction(client, payment, uovWallet)

      const signingPubKey = response.result.tx_json.SigningPubKey ?? ''
      assert.equal(signingPubKey, uovWallet.publicKey)
      assert.lengthOf(signingPubKey, ACCOUNT_REFERENCE_HEX_LENGTH)
      assert.isTrue(signingPubKey.startsWith('F1'))
      assert.equal(
        await getXRPBalance(client, destination),
        String(Number(balanceBefore) + Number(AMOUNT)),
      )
    },
    TIMEOUT,
  )

  it(
    'a payment signed by the reference of an unpublished key gives terNO_PQ_KEY',
    async () => {
      const { client } = testContext
      // Runs only against an xrpld that has UOV keys (branch xrplf/uov).
      if (!(await isAmendmentKnown(client, 'QuantumUOV'))) {
        return
      }
      const uovWallet = Wallet.generate(ECDSA.uov)
      await fundAccount(client, uovWallet)
      const destination = testContext.wallet.classicAddress
      const balanceBefore = await getXRPBalance(client, destination)

      const payment: Payment = {
        TransactionType: 'Payment',
        Account: uovWallet.classicAddress,
        Destination: destination,
        Amount: AMOUNT,
      }
      await testTransaction(
        client,
        payment,
        uovWallet,
        undefined,
        'terNO_PQ_KEY',
      )

      await ledgerAccept(client)
      assert.equal(await getXRPBalance(client, destination), balanceBefore)
    },
    TIMEOUT,
  )
})
