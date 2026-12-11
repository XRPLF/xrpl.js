import { assert } from 'chai'
import { XrplDefinitions } from 'ripple-binary-codec'

import { Batch, Payment, ValidationError, Wallet } from '../../src'
import { convertTxFlagsToNumber } from '../../src/models/utils/flags'
import rippled from '../fixtures/rippled'
import {
  setupClient,
  teardownClient,
  type XrplTestContext,
} from '../setupClient'

const definitions = new XrplDefinitions({
  ...rippled.definitions.customDefinition,
  TRANSACTION_FLAGS: {
    TokenSwapPropose: { tfExampleFlag: 65536 },
    // Deliberately wrong: xrpl.js must keep using its own value for Payment.
    Payment: { tfPartialPayment: 1 },
    universal: { tfFullyCanonicalSig: 2147483648, tfInnerBatchTxn: 1073741824 },
  },
})
const definitionsWithoutFlags = new XrplDefinitions(
  rippled.definitions.customDefinition,
)

const wallet = Wallet.fromSeed('ss1x3KLrSvfg7irFc1D929WXZ7z9H')

function customTx(flags: unknown): Payment {
  return {
    Account: wallet.address,
    TransactionType: 'TokenSwapPropose',
    Flags: flags,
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
  } as unknown as Payment
}

describe('object-style Flags for custom transaction types', function () {
  it('wallet.sign resolves custom and universal flag names', function () {
    const asObject = wallet.sign(
      customTx({ tfExampleFlag: true, tfFullyCanonicalSig: true }),
      false,
      definitions,
    )
    const asNumber = wallet.sign(
      customTx(65536 + 2147483648),
      false,
      definitions,
    )
    assert.equal(asObject.tx_blob, asNumber.tx_blob)

    const onlyCustom = wallet.sign(
      customTx({ tfExampleFlag: true }),
      false,
      definitions,
    )
    assert.equal(
      onlyCustom.tx_blob,
      wallet.sign(customTx(65536), false, definitions).tx_blob,
    )
  })

  it('wallet.sign resolves object Flags of a custom inner Batch transaction', function () {
    const batch = (innerFlags: unknown): Batch =>
      ({
        TransactionType: 'Batch',
        Account: wallet.address,
        Flags: 0x10000,
        Sequence: 1,
        Fee: '10',
        RawTransactions: [
          { RawTransaction: { ...customTx(innerFlags), Fee: '0' } },
        ],
      }) as unknown as Batch
    assert.equal(
      wallet.sign(
        batch({ tfExampleFlag: true, tfInnerBatchTxn: true }),
        false,
        definitions,
      ).tx_blob,
      wallet.sign(batch(65536 + 0x40000000), false, definitions).tx_blob,
    )
  })

  it('wallet.sign still rejects an unknown flag name', function () {
    assert.throws(
      () => wallet.sign(customTx({ tfNotAFlag: true }), false, definitions),
      ValidationError,
      /^Invalid flag tfNotAFlag\./u,
    )
  })

  it('without flag data the error is the one thrown before', function () {
    const tx = customTx({ tfExampleFlag: true })
    const expected =
      'Invalid flag tfExampleFlag. Valid flags are {"1073741824":"tfInnerBatchTxn","tfInnerBatchTxn":1073741824}'
    assert.throws(() => convertTxFlagsToNumber(tx), ValidationError, expected)
    assert.throws(
      () => convertTxFlagsToNumber(tx, definitionsWithoutFlags),
      ValidationError,
      expected,
    )
  })

  it('accepts definitions that have no transactionFlags property', function () {
    const oldDefinitions = new XrplDefinitions(
      rippled.definitions.customDefinition,
    )
    // @ts-expect-error -- mimic definitions built by an older ripple-binary-codec
    delete oldDefinitions.transactionFlags
    assert.equal(convertTxFlagsToNumber(customTx({}), oldDefinitions), 0)
  })

  it('lists the merged flags in the error when definitions contribute names', function () {
    assert.throws(
      () => convertTxFlagsToNumber(customTx({ tfNotAFlag: true }), definitions),
      ValidationError,
      /"tfFullyCanonicalSig":2147483648,"tfExampleFlag":65536/u,
    )
  })

  it('built-in types ignore the definitions', function () {
    const payment = {
      TransactionType: 'Payment',
      Account: wallet.address,
      Destination: 'rJyZ28c179hKg7Gwt4P2S8zgzUTmMUMmzs',
      Amount: '1',
      Flags: { tfPartialPayment: true },
    } as unknown as Payment
    assert.equal(convertTxFlagsToNumber(payment), 131072)
    assert.equal(convertTxFlagsToNumber(payment, definitions), 131072)
    assert.equal(
      convertTxFlagsToNumber(payment, definitionsWithoutFlags),
      131072,
    )
  })
})

describe('client.autofill with custom definitions flags', function () {
  let testContext: XrplTestContext

  beforeEach(async () => {
    testContext = await setupClient()
  })
  afterEach(async () => teardownClient(testContext))

  it('converts object Flags of a custom type using client.definitions', async function () {
    testContext.client.definitions = definitions
    const result = await testContext.client.autofill(
      customTx({ tfExampleFlag: true }),
    )
    assert.strictEqual(result.Flags, 65536)
  })

  it('converts object Flags of a custom inner Batch transaction using client.definitions', async function () {
    testContext.client.definitions = definitions
    const inner = {
      ...customTx({ tfExampleFlag: true, tfInnerBatchTxn: true }),
      Fee: '0',
    }
    const batch = {
      TransactionType: 'Batch',
      Account: wallet.address,
      Flags: 0x10000,
      Sequence: 1,
      Fee: '10',
      LastLedgerSequence: 99999999,
      RawTransactions: [{ RawTransaction: inner }],
    }
    const result = await testContext.client.autofill(batch as never)
    assert.strictEqual(
      (result as unknown as typeof batch).RawTransactions[0].RawTransaction
        .Flags,
      65536 + 0x40000000,
    )
  })
})
