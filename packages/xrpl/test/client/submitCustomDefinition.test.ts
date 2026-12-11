import { assert } from 'chai'
import { XrplDefinitions } from 'ripple-binary-codec'

import { Wallet } from '../../src'
import { hashSignedTx } from '../../src/utils/hashes'
import rippled from '../fixtures/rippled'
import {
  setupClient,
  teardownClient,
  type XrplTestContext,
} from '../setupClient'

describe('client.submit / submitAndWait with custom definitions', function () {
  let testContext: XrplTestContext
  let wallet: Wallet
  let customDefinitions: XrplDefinitions

  const baseTx = (): Record<string, unknown> => ({
    Account: wallet.address,
    TransactionType: 'TokenSwapPropose',
    Flags: 2147483648,
    Sequence: 33626,
    Fee: '10',
    LastLedgerSequence: 99999999,
    AccountOther: 'rJyZ28c179hKg7Gwt4P2S8zgzUTmMUMmzs',
    Expiration: 773819038,
    Amount: {
      currency: 'AAA',
      issuer: 'rDCcTxoALtAryzk4TE3mxU9hpjRm5vQcxT',
      value: '1',
    },
    AmountOther: {
      currency: 'BBB',
      issuer: 'rDCcTxoALtAryzk4TE3mxU9hpjRm5vQcxT',
      value: '1',
    },
  })

  /**
   * Records the tx_blob of every submit request and replies with success.
   *
   * @returns The array the captured blobs are pushed to.
   */
  function captureSubmit(): string[] {
    const blobs: string[] = []
    testContext.mockRippled!.addResponse('submit', (request) => {
      blobs.push((request as unknown as { tx_blob: string }).tx_blob)
      return rippled.submit.success
    })
    return blobs
  }

  beforeEach(async () => {
    testContext = await setupClient()
    wallet = Wallet.fromSeed('ss1x3KLrSvfg7irFc1D929WXZ7z9H')
    customDefinitions = new XrplDefinitions(
      rippled.definitions.customDefinition,
    )
    testContext.client.definitions = customDefinitions
  })
  afterEach(async () => teardownClient(testContext))

  it('submit signs an unsigned custom transaction with the client definitions', async function () {
    const blobs = captureSubmit()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- unknown transaction type
    const tx = baseTx() as any

    await testContext.client.submit(tx, { wallet, autofill: false })

    assert.deepEqual(blobs, [wallet.sign(tx, false, customDefinitions).tx_blob])
  })

  it('submit accepts an already signed custom blob', async function () {
    const blobs = captureSubmit()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- unknown transaction type
    const blob = wallet.sign(baseTx() as any, false, customDefinitions).tx_blob

    const response = await testContext.client.submit(blob)

    assert.equal(response.result.engine_result, 'tesSUCCESS')
    assert.deepEqual(blobs, [blob])
  })

  it('submitAndWait resolves for a custom transaction', async function () {
    const blobs = captureSubmit()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- unknown transaction type
    const tx = baseTx() as any
    const { tx_blob: expectedBlob } = wallet.sign(tx, false, customDefinitions)
    const expectedHash = hashSignedTx(expectedBlob, customDefinitions)
    const txHashes: string[] = []
    testContext.mockRippled!.addResponse('ledger', rippled.ledger.normal)
    testContext.mockRippled!.addResponse('tx', (request) => {
      txHashes.push((request as unknown as { transaction: string }).transaction)
      return { ...rippled.tx.Payment, result: { validated: true } }
    })

    const response = await testContext.client.submitAndWait(tx, {
      wallet,
      autofill: false,
    })

    assert.isTrue(response.result.validated)
    assert.deepEqual(blobs, [expectedBlob])
    assert.deepEqual(txHashes, [expectedHash])
  })

  it('submitAndWait accepts an already signed custom blob', async function () {
    const blobs = captureSubmit()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- unknown transaction type
    const blob = wallet.sign(baseTx() as any, false, customDefinitions).tx_blob
    testContext.mockRippled!.addResponse('ledger', rippled.ledger.normal)
    testContext.mockRippled!.addResponse('tx', {
      ...rippled.tx.Payment,
      result: { validated: true },
    })

    const response = await testContext.client.submitAndWait(blob)

    assert.isTrue(response.result.validated)
    assert.deepEqual(blobs, [blob])
  })

  it('submit with autofill (default) on a custom transaction', async function () {
    captureSubmit()
    testContext.mockRippled!.addResponse(
      'account_info',
      rippled.account_info.normal,
    )
    testContext.mockRippled!.addResponse('ledger', rippled.ledger.normal)
    testContext.mockRippled!.addResponse(
      'server_info',
      rippled.server_info.normal,
    )
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- unknown transaction type
    const tx = baseTx() as any
    delete tx.Sequence
    delete tx.Fee
    delete tx.LastLedgerSequence

    const response = await testContext.client.submit(tx, { wallet })
    assert.equal(response.result.engine_result, 'tesSUCCESS')
  })
})
